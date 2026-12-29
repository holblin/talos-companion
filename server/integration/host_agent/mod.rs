//! Explicit host CLI. Never started by the web service or container entrypoint.
use super::{
    host_bridge::{FILE, Job, READY},
    host_capture, host_transaction, omni,
};
use anyhow::{Context, Result, ensure};
use serde_json::Value;
use std::{
    collections::BTreeMap,
    fs::{self, File},
    io::{Read, Write},
    path::{Path, PathBuf},
    process::Command,
    thread::sleep,
    time::{Duration, Instant},
};
use uuid::Uuid;

const ROOTS: [&str; 5] = ["config", "data", "keys", "certs", "managed"];
struct Options {
    name: String,
    dir: PathBuf,
    mounts: BTreeMap<String, PathBuf>,
    capture: bool,
    origins: Option<(String, String)>,
}
fn directory(s: String) -> Result<PathBuf> {
    let p = PathBuf::from(s);
    ensure!(
        p.is_absolute() && p.components().count() >= 3 && p.canonicalize()? == p && p.is_dir(),
        "Expected a canonical absolute directory"
    );
    Ok(p)
}
fn origin(s: String) -> Result<String> {
    ensure!(
        omni::origin(&s).ok().as_ref() == Some(&s),
        "Specify a bare HTTPS origin"
    );
    Ok(s)
}
fn parse(mut args: impl Iterator<Item = String>) -> Result<Options> {
    let mut values = BTreeMap::new();
    let mut capture = false;
    let mut approved = false;
    while let Some(flag) = args.next() {
        match flag.as_str() {
            "--allow-restart" => approved = true,
            "--capture" => capture = true,
            _ => {
                let val = args.next().context("Expected a flag value")?;
                ensure!(values.insert(flag, val).is_none(), "Duplicate option");
            }
        }
    }
    ensure!(
        approved,
        "Pass --allow-restart only after reviewing downtime"
    );
    let name = values
        .remove("--container")
        .context("Specify --container")?;
    ensure!(
        !name.is_empty()
            && !name.starts_with('-')
            && name
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c)),
        "Invalid container name"
    );
    let dir = directory(values.remove("--exchange").context("Specify --exchange")?)?;
    let mut mounts = BTreeMap::<String, PathBuf>::new();
    for root in ROOTS {
        if let Some(path) = values.remove(&format!("--{root}")) {
            let path = directory(path)?;
            for other in mounts.values().chain(std::iter::once(&dir)) {
                ensure!(
                    !other.starts_with(&path) && !path.starts_with(other),
                    "Overlapping directories"
                );
            }
            mounts.insert(format!("/{root}"), path);
        }
    }
    ensure!(mounts.contains_key("/config"), "Specify --config");
    let origins = if let Some(issuer) = values.remove("--apply-issuer") {
        Some((
            origin(issuer)?,
            origin(values.remove("--api").context("Specify --api")?)?,
        ))
    } else {
        None
    };
    ensure!(
        values.is_empty() && (capture || origins.is_some()),
        "Unknown options or no operation enabled"
    );
    Ok(Options {
        name,
        dir,
        mounts,
        capture,
        origins,
    })
}

fn docker(args: &[&str]) -> Result<Vec<u8>> {
    let result = Command::new("/usr/bin/timeout")
        .args([
            "-k",
            "5",
            "90",
            "/usr/bin/docker",
            "--host=unix:///var/run/docker.sock",
        ])
        .args(args)
        .output()?;
    ensure!(
        result.status.success(),
        "Docker operation failed or timed out"
    );
    Ok(result.stdout)
}
fn inspect(id: &str) -> Result<Value> {
    let data: Vec<Value> = serde_json::from_slice(&docker(&["container", "inspect", id])?)?;
    ensure!(data.len() == 1, "Ambiguous container");
    Ok(data.into_iter().next().unwrap())
}
fn running(info: &Value) -> bool {
    info["State"]["Status"] == "running" && info["State"]["Health"]["Status"] != "unhealthy"
}
fn validate(opt: &Options, info: &Value) -> Result<String> {
    let id = info["Id"].as_str().context("Missing container ID")?;
    ensure!(
        id.len() == 64
            && id.bytes().all(|b| b.is_ascii_hexdigit())
            && info["Name"] == format!("/{}", opt.name)
            && running(info),
        "Expected the exact running Omni container"
    );
    ensure!(
        info["Args"] == serde_json::json!(["--config-path=/config/omni.yaml"])
            || info["Args"] == serde_json::json!(["--config-path", "/config/omni.yaml"]),
        "Only a single /config/omni.yaml without CLI overrides is supported"
    );
    let mounts = info["Mounts"].as_array().context("Missing mounts")?;
    ensure!(
        mounts.len() == opt.mounts.len(),
        "All Omni mounts must be explicitly specified"
    );
    for (key, path) in &opt.mounts {
        ensure!(
            path.canonicalize()? == *path
                && mounts.iter().any(|m| m["Destination"] == *key
                    && m["Type"] == "bind"
                    && m["Source"].as_str() == path.to_str()),
            "Omni mount mismatch"
        );
    }
    Ok(id.to_owned())
}
fn check_dir(path: &Path, mode: u32) -> Result<()> {
    #[cfg(target_os = "linux")]
    {
        use std::os::unix::fs::MetadataExt;
        let m = path.symlink_metadata()?;
        ensure!(
            m.is_dir()
                && m.uid() == 0
                && m.mode() & 0o7777 == mode
                && (mode != 0o1770 || m.gid() == 100),
            "Require root-owned exchange 1770 group 100 and private state 0700"
        );
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (path, mode);
        anyhow::bail!("Linux host required");
    }
    #[cfg(target_os = "linux")]
    Ok(())
}
fn request(path: &Path, limit: u64) -> Result<Vec<u8>> {
    let meta = path.symlink_metadata()?;
    ensure!(
        meta.is_file()
            && meta.len() <= limit
            && meta.modified()?.elapsed()? < Duration::from_secs(120),
        "Stale or invalid request"
    );
    #[cfg(target_os = "linux")]
    {
        use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
        ensure!(
            meta.uid() == 99 && meta.nlink() == 1 && meta.mode() & 0o077 == 0,
            "Invalid request owner or mode"
        );
        let file = File::options()
            .read(true)
            .custom_flags(0o400000 | 0o4000)
            .open(path)?;
        let opened = file.metadata()?;
        ensure!(
            opened.ino() == meta.ino() && opened.dev() == meta.dev(),
            "Request changed"
        );
        let mut buf = Vec::new();
        file.take(limit + 1).read_to_end(&mut buf)?;
        ensure!(buf.len() as u64 == meta.len(), "Request length changed");
        Ok(buf)
    }
    #[cfg(not(target_os = "linux"))]
    {
        let mut buf = Vec::new();
        File::open(path)?.take(limit + 1).read_to_end(&mut buf)?;
        Ok(buf)
    }
}
fn publish(dir: &Path, name: &str, mut file: tempfile::NamedTempFile) -> Result<()> {
    file.flush()?;
    file.as_file().sync_all()?;
    #[cfg(target_os = "linux")]
    std::os::unix::fs::chown(file.path(), Some(99), None)?;
    file.persist_noclobber(dir.join(name))?;
    Ok(())
}
fn signal(dir: &Path, id: Uuid, label: &str) -> Result<()> {
    publish(
        dir,
        &format!("{id}.{label}"),
        tempfile::NamedTempFile::new_in(dir.join(".native"))?,
    )
}
fn authorized(opt: &Options, job: &Job) -> Result<()> {
    let (issuer, api) = opt.origins.as_ref().context("Apply is disabled")?;
    let candidate: Value =
        serde_yaml_ng::from_str(&job.yaml).map_err(|_| anyhow::anyhow!("Invalid YAML"))?;
    ensure!(
        &job.issuer == issuer
            && &job.target == api
            && candidate["auth"]["oidc"]["providerURL"] == *issuer,
        "Host-pinned origins differ"
    );
    if let Some(advertised) = candidate.pointer("/services/api/advertisedURL") {
        ensure!(
            omni::origin(advertised.as_str().unwrap_or_default())
                .ok()
                .as_ref()
                == Some(api),
            "Advertised Omni URL differs"
        );
    }
    Ok(())
}
fn apply(opt: &Options, cid: &str, job: &Job) -> Result<()> {
    authorized(opt, job)?;
    let id = job.id;
    let backup = opt.dir.join(".native").join(format!("{id}.yaml"));
    eprintln!("Private rollback file: {}", backup.display());
    host_transaction::apply(
        &opt.mounts["/config"].join("omni.yaml"),
        &backup,
        &job.expected,
        &job.yaml,
        || {
            docker(&["restart", "--time", "60", cid])?;
            ensure!(running(&inspect(cid)?), "Omni restart failed");
            Ok(())
        },
        || {
            if signal(&opt.dir, id, "restarted").is_err() {
                return false;
            }
            let end = Instant::now() + Duration::from_secs(90);
            while Instant::now() < end && opt.dir.join(FILE).is_file() {
                if request(&opt.dir.join(format!("{id}.healthy")), 2).is_ok_and(|v| v == b"ok") {
                    return inspect(cid).is_ok_and(|info| running(&info));
                }
                sleep(Duration::from_secs(1));
            }
            false
        },
    )?;
    signal(&opt.dir, id, "done")
}
fn capture(opt: &Options, cid: &str, id: Uuid) -> Result<()> {
    let mut tar = tempfile::NamedTempFile::new_in(opt.dir.join(".native"))?;
    host_capture::capture(
        &opt.mounts,
        tar.as_file_mut(),
        || {
            docker(&["stop", "--time", "60", cid])?;
            let state = &inspect(cid)?["State"];
            ensure!(
                state["Status"] == "exited"
                    && matches!(state["ExitCode"].as_i64(), Some(0 | 143))
                    && state["OOMKilled"] == false,
                "Unclean stop"
            );
            Ok(())
        },
        || {
            docker(&["start", cid])?;
            ensure!(
                running(&inspect(cid)?),
                "Check Omni immediately: restart failed"
            );
            Ok(())
        },
    )?;
    ensure!(opt.dir.join("request").is_file(), "Request withdrawn");
    publish(&opt.dir, &format!("{id}.tar"), tar)
}

fn poll(opt: &Options, cid: &str, file: &str) -> Result<()> {
    let path = opt.dir.join(file);
    if !path.exists() {
        return Ok(());
    }
    let bytes = request(&path, 1024 * 1024)?;
    let (id, job) = if file == FILE {
        let job: Job = serde_json::from_slice(&bytes).context("Invalid host request")?;
        (job.id, Some(job))
    } else {
        let token = std::str::from_utf8(&bytes)?.trim_end_matches('\n');
        let id = Uuid::parse_str(token)?;
        ensure!(token == id.to_string(), "Invalid capture ID");
        (id, None)
    };
    let marker = opt.dir.join(".native").join(id.to_string());
    match File::create_new(marker) {
        Ok(_) => {}
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => return Ok(()),
        Err(e) => return Err(e.into()),
    }
    let result = (|| {
        ensure!(
            validate(opt, &inspect(cid)?)? == cid && request(&path, 1024 * 1024)? == bytes,
            "Container or request changed"
        );
        if let Some(job) = job {
            apply(opt, cid, &job)
        } else {
            capture(opt, cid, id)
        }
    })();
    if result.is_err() {
        let _ = signal(&opt.dir, id, "failed");
    }
    result
}

fn cleanup(dir: &Path) -> Result<()> {
    for entry in dir.read_dir()? {
        let entry = entry?;
        let name = entry.file_name();
        let Some((token, suffix)) = name.to_str().and_then(|s| s.split_once('.')) else {
            continue;
        };
        if matches!(suffix, "tar" | "failed" | "done" | "restarted" | "healthy")
            && Uuid::parse_str(token).is_ok()
            && entry.file_type()?.is_file()
            && entry.metadata()?.modified()?.elapsed()?.as_secs() > 3600
        {
            fs::remove_file(entry.path())?;
        }
    }
    Ok(())
}

pub fn run() -> Result<()> {
    let opt = parse(std::env::args().skip(2))?;
    check_dir(&opt.dir, 0o1770)?;
    let lock = File::open(&opt.dir)?;
    lock.try_lock()
        .context("Another helper owns the exchange")?;
    let private = opt.dir.join(".native");
    if !private.exists() {
        #[cfg(target_os = "linux")]
        {
            use std::os::unix::fs::DirBuilderExt;
            fs::DirBuilder::new().mode(0o700).create(&private)?;
        }
    }
    check_dir(&private, 0o700)?;
    let cid = validate(&opt, &inspect(&opt.name)?)?;
    #[cfg(target_os = "linux")]
    if opt.origins.is_some() {
        use std::os::unix::fs::MetadataExt;
        let parent = &opt.mounts["/config"];
        let config = parent.join("omni.yaml").symlink_metadata()?;
        ensure!(
            parent.metadata()?.mode() & 0o022 == 0
                && config.is_file()
                && config.nlink() == 1
                && config.mode() & 0o7177 == 0,
            "Require a private single-link omni.yaml and a config directory writable only by its owner"
        );
    }
    for file in [FILE, "request"] {
        ensure!(
            !opt.dir.join(file).try_exists()?,
            "A pending request exists. Inspect Omni and clear stale requests before starting."
        );
    }
    let mut sweep = Instant::now();
    loop {
        if sweep <= Instant::now() {
            cleanup(&opt.dir)?;
            sweep = Instant::now() + Duration::from_secs(60);
        }
        if opt.origins.is_some() {
            let marker = tempfile::NamedTempFile::new_in(&private)?;
            marker.persist(opt.dir.join(READY))?;
            if let Err(error) = poll(&opt, &cid, FILE) {
                eprintln!("Omni configuration: {error}");
            }
        }
        if opt.capture
            && let Err(error) = poll(&opt, &cid, "request")
        {
            eprintln!("Omni capture: {error}");
        }
        sleep(Duration::from_secs(1));
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    fn options() -> Options {
        Options {
            name: "Omni".into(),
            dir: "/private/exchange".into(),
            mounts: BTreeMap::new(),
            capture: true,
            origins: Some(("https://issuer.test".into(), "https://omni.test".into())),
        }
    }
    #[test]
    fn pin_the_running_container_and_forbid_overrides() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().canonicalize().unwrap();
        let mut opt = options();
        opt.mounts.insert("/config".into(), path.clone());
        let mut data = json!({"Name":"/Omni","Id":"a".repeat(64),"Args":["--config-path=/config/omni.yaml"],"State":{"Status":"running"},"Mounts":[{"Type":"bind","Source":path,"Destination":"/config"}]});
        assert!(validate(&opt, &data).is_ok());
        data["Name"] = json!("/Other");
        assert!(validate(&opt, &data).is_err());
        data["Name"] = json!("/Omni");
        data["Args"] = json!(["--config-path=/config/other.yaml"]);
        assert!(validate(&opt, &data).is_err());
    }
    #[test]
    fn require_both_operator_pins() {
        let mut job = Job {
            id: Uuid::new_v4(),
            expected: String::new(),
            issuer: "https://issuer.test".into(),
            target: "https://omni.test".into(),
            yaml: "auth: {oidc: {providerURL: 'https://issuer.test'}}".into(),
        };
        assert!(authorized(&options(), &job).is_ok());
        job.yaml = "auth: {oidc: {providerURL: 'https://other.test'}}".into();
        assert!(authorized(&options(), &job).is_err());
        assert!(parse(["--capture".to_string()].into_iter()).is_err());
    }
}
