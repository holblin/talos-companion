use anyhow::Result;
use std::{collections::BTreeMap, fs::File, path::PathBuf};

/// The caller owns Docker verification and must discard the output on any error.
pub fn capture(
    mounts: &BTreeMap<String, PathBuf>,
    output: &mut File,
    stop: impl FnOnce() -> Result<()>,
    start: impl FnOnce() -> Result<()>,
) -> Result<()> {
    #[cfg(target_os = "linux")]
    {
        linux::run(mounts, output, stop, start)
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (mounts, output, stop, start);
        anyhow::bail!("Host capture requires Linux")
    }
}

#[cfg(target_os = "linux")]
mod linux {
    use super::*;
    use anyhow::{Context, ensure};
    use std::{
        fs::{self, Metadata},
        io::{Read, Seek},
        os::{
            fd::AsRawFd,
            unix::fs::{MetadataExt, OpenOptionsExt},
        },
        path::{Component, Path},
    };

    // Linux asm-generic open flags used on Unraid. O_PATH pins even a device
    // or FIFO without opening it for I/O. Inspect before reopening via procfs.
    fn pin(path: &Path) -> Result<File> {
        const O_PATH: i32 = 0o10000000;
        const O_NOFOLLOW: i32 = 0o400000;
        Ok(File::options()
            .read(true)
            .custom_flags(O_PATH | O_NOFOLLOW)
            .open(path)?)
    }

    fn fd_path(file: &File) -> PathBuf {
        format!("/proc/self/fd/{}", file.as_raw_fd()).into()
    }

    fn root(path: &Path) -> Result<File> {
        ensure!(
            path.is_absolute() && path.components().count() >= 3,
            "Unsafe bind path"
        );
        let mut dir = File::open("/")?;
        for part in path.components().skip(1) {
            let Component::Normal(name) = part else {
                anyhow::bail!("Unsafe bind component")
            };
            dir = pin(&fd_path(&dir).join(name))?;
            ensure!(dir.metadata()?.is_dir(), "Expected a real bind directory");
        }
        Ok(dir)
    }

    fn identity(m: &Metadata) -> (u64, u64) {
        (m.dev(), m.ino())
    }

    fn append(
        archive: &mut tar::Builder<&mut File>,
        entry: &File,
        member: &Path,
        device: u64,
        output: (u64, u64),
        depth: usize,
    ) -> Result<()> {
        ensure!(depth <= 128, "Excessive capture depth");
        let m = entry.metadata()?;
        ensure!(
            m.dev() == device && identity(&m) != output,
            "Nested filesystem or capture output"
        );
        ensure!(
            m.is_dir() || (m.is_file() && m.nlink() == 1),
            "Unsupported file or link"
        );
        let mut header = tar::Header::new_gnu();
        header.set_metadata(&m);
        let path = fd_path(entry);
        if m.is_dir() {
            archive.append_data(&mut header, member, std::io::empty())?;
            let mut names = fs::read_dir(&path)?
                .map(|e| e.map(|e| e.file_name()))
                .collect::<std::io::Result<Vec<_>>>()?;
            names.sort();
            for name in names {
                ensure!(
                    !name.as_encoded_bytes().contains(&b'\\'),
                    "Unsafe archive name"
                );
                let child = pin(&path.join(&name))?;
                append(
                    archive,
                    &child,
                    &member.join(name),
                    device,
                    output,
                    depth + 1,
                )?;
            }
        } else {
            let mut source = File::open(path)?.take(m.len());
            archive.append_data(&mut header, member, &mut source)?;
            ensure!(source.limit() == 0, "Short capture read");
        }
        let after = entry.metadata()?;
        ensure!(
            m.len() == after.len()
                && m.ctime() == after.ctime()
                && m.ctime_nsec() == after.ctime_nsec()
                && m.nlink() == after.nlink(),
            "Source changed during capture"
        );
        Ok(())
    }

    pub(super) fn run(
        mounts: &BTreeMap<String, PathBuf>,
        output: &mut File,
        stop: impl FnOnce() -> Result<()>,
        start: impl FnOnce() -> Result<()>,
    ) -> Result<()> {
        ensure!(
            mounts.contains_key("/config")
                && (mounts.len() == 1 || mounts.contains_key("/data"))
                && mounts.keys().all(|k| matches!(
                    k.as_str(),
                    "/config" | "/data" | "/keys" | "/certs" | "/managed"
                )),
            "Invalid Omni mounts"
        );
        let out = output.metadata()?;
        ensure!(
            out.is_file() && out.len() == 0 && output.stream_position()? == 0,
            "Expected empty capture output"
        );
        let mut roots = Vec::new();
        for (key, path) in mounts {
            let dir = root(path)?;
            let id = identity(&dir.metadata()?);
            for (_, other, _, other_id) in &roots {
                ensure!(
                    !path.starts_with(other)
                        && !Path::new(other).starts_with(path)
                        && id != *other_id,
                    "Overlapping Omni binds"
                );
            }
            roots.push((&key[1..], path, dir, id));
        }

        // A timeout may mean Docker already stopped the container. Restart
        // even on unwind, then preserve the original panic for the caller.
        let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| -> Result<()> {
            stop().context("Stopping Omni")?;
            let mut archive = tar::Builder::new(&mut *output);
            for (name, path, dir, id) in &roots {
                ensure!(
                    identity(&root(path)?.metadata()?) == *id,
                    "Bind replaced during stop"
                );
                if roots.len() == 1 {
                    let data = pin(&fd_path(dir).join("data"))?;
                    ensure!(
                        data.metadata()?.is_dir()
                            && pin(&fd_path(&data).join("etcd"))?.metadata()?.is_dir()
                            && pin(&fd_path(dir).join("omni.asc"))?.metadata()?.is_file(),
                        "Expected data/etcd and omni.asc in the single config bind"
                    );
                }
                append(&mut archive, dir, Path::new(name), id.0, identity(&out), 0)?;
            }
            archive.into_inner()?.sync_all()?;
            Ok(())
        }));
        let restart = start().context("Restarting Omni");
        let captured = result.unwrap_or_else(|panic| std::panic::resume_unwind(panic));
        if let Err(error) = restart {
            if let Err(cause) = captured {
                return Err(error.context(format!(
                    "Capture failed ({cause:#}) and Omni restart failed"
                )));
            }
            return Err(error);
        }
        captured
    }
}

#[cfg(all(test, target_os = "linux"))]
mod tests {
    use super::*;
    use std::{
        cell::Cell,
        fs,
        io::{Read, Seek},
        os::unix::{fs::symlink, net::UnixListener},
    };

    fn fixture() -> Result<(tempfile::TempDir, BTreeMap<String, PathBuf>)> {
        let tmp = tempfile::tempdir()?;
        let config = tmp.path().join("config");
        fs::create_dir_all(config.join("data/etcd"))?;
        fs::write(config.join("omni.asc"), b"mock key")?;
        fs::write(config.join("data/etcd/db"), b"before")?;
        Ok((tmp, BTreeMap::from([("/config".into(), config)])))
    }

    #[test]
    fn streams_both_layouts_while_stopped() -> Result<()> {
        for single in [true, false] {
            let (tmp, mut mounts) = fixture()?;
            if !single {
                fs::rename(tmp.path().join("config/data"), tmp.path().join("data"))?;
                for name in ["data", "certs", "keys", "managed"] {
                    let dir = tmp.path().join(name);
                    fs::create_dir_all(&dir)?;
                    mounts.insert(format!("/{name}"), dir);
                }
            }
            let db = if single {
                "config/data/etcd/db"
            } else {
                "data/etcd/db"
            };
            let mut output = tempfile::tempfile()?;
            capture(
                &mounts,
                &mut output,
                || {
                    fs::write(tmp.path().join(db), b"cold")?;
                    Ok(())
                },
                || {
                    fs::write(tmp.path().join(db), b"running")?;
                    Ok(())
                },
            )?;
            output.rewind()?;
            let mut files = BTreeMap::new();
            for entry in tar::Archive::new(output).entries()? {
                let mut entry = entry?;
                let mut data = String::new();
                entry.read_to_string(&mut data)?;
                files.insert(entry.path()?.into_owned(), data);
            }
            for key in mounts.keys() {
                assert!(files.contains_key(std::path::Path::new(&key[1..])));
            }
            assert_eq!(files[&PathBuf::from(db)], "cold");
            assert_eq!(files[&PathBuf::from("config/omni.asc")], "mock key");
            assert_eq!(fs::read(tmp.path().join(db))?, b"running");
        }
        Ok(())
    }

    #[test]
    fn rejects_unsafe_entries_and_restarts() -> Result<()> {
        for kind in [
            "symlink",
            "hardlink",
            "socket",
            "backslash",
            "swap",
            "missing",
        ] {
            let (tmp, mounts) = fixture()?;
            let config = &mounts["/config"];
            let child = config.join("bad");
            let started = Cell::new(false);
            let result = capture(
                &mounts,
                &mut tempfile::tempfile()?,
                || {
                    match kind {
                        "symlink" => symlink("/", child)?,
                        "hardlink" => fs::hard_link(config.join("omni.asc"), child)?,
                        "socket" => drop(UnixListener::bind(child)?),
                        "missing" => fs::remove_file(config.join("omni.asc"))?,
                        "backslash" => fs::write(config.join("a\\b"), b"")?,
                        _ => {
                            fs::rename(config, tmp.path().join("old"))?;
                            fs::create_dir(config)?;
                        }
                    }
                    Ok(())
                },
                || {
                    started.set(true);
                    Ok(())
                },
            );
            assert!(result.is_err() && started.get(), "{kind}");
        }
        Ok(())
    }

    #[test]
    fn reports_both_callback_failures_and_restarts_on_unwind() -> Result<()> {
        let (_tmp, mounts) = fixture()?;
        let mut output = tempfile::tempfile()?;
        let err = capture(
            &mounts,
            &mut output,
            || anyhow::bail!("partial stop"),
            || anyhow::bail!("start failed"),
        )
        .unwrap_err();
        let message = format!("{err:#}");
        assert!(message.contains("partial stop") && message.contains("start failed"));
        assert_eq!(output.metadata()?.len(), 0);
        let started = Cell::new(false);
        let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            capture(
                &mounts,
                &mut output,
                || panic!("stop"),
                || {
                    started.set(true);
                    Ok(())
                },
            )
        }));
        assert!(result.is_err() && started.get());
        Ok(())
    }

    #[test]
    fn rejects_overlapping_sources_before_stop() -> Result<()> {
        let (_tmp, mut mounts) = fixture()?;
        mounts.insert("/data".into(), mounts["/config"].join("data"));
        assert!(
            capture(
                &mounts,
                &mut tempfile::tempfile()?,
                || panic!("stop"),
                || panic!("start")
            )
            .is_err()
        );
        Ok(())
    }
}
