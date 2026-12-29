use anyhow::{Context, Result, ensure};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File, Metadata},
    io::{Read, Write},
    path::{Component, Path},
};
use tempfile::NamedTempFile;

const LIMIT: usize = 256 * 1024;

fn parse(bytes: &[u8]) -> Result<Value> {
    ensure!(bytes.len() <= LIMIT, "Omni configuration exceeds 256 KiB");
    // Parse through YAML's own mapping visitor to reject duplicate keys.
    let yaml: serde_yaml_ng::Value =
        serde_yaml_ng::from_slice(bytes).map_err(|_| anyhow::anyhow!("Invalid Omni YAML"))?;
    fn plain(v: &serde_yaml_ng::Value) -> bool {
        use serde_yaml_ng::Value::*;
        match v {
            Mapping(m) => m
                .iter()
                .all(|(k, v)| k.is_string() && k != "<<" && plain(v)),
            Sequence(s) => s.iter().all(plain),
            Number(n) => n.as_f64().is_some_and(f64::is_finite),
            Tagged(_) => false,
            _ => true,
        }
    }
    ensure!(
        yaml.is_mapping() && plain(&yaml),
        "Expected a plain YAML mapping"
    );
    Ok(serde_json::to_value(yaml)?)
}

fn validate(original: &[u8], yaml: &str) -> Result<()> {
    let mut allowed = parse(original)?;
    let candidate = parse(yaml.as_bytes())?;
    let oidc = &candidate["auth"]["oidc"];
    let provider = oidc["providerURL"]
        .as_str()
        .context("Missing provider URL")?;
    let url = url::Url::parse(provider).context("Invalid provider URL")?;
    ensure!(
        url.scheme() == "https"
            && url.host().is_some()
            && provider == url.origin().ascii_serialization(),
        "Expected a bare HTTPS provider origin"
    );
    for key in ["clientID", "clientSecret"] {
        ensure!(
            oidc[key]
                .as_str()
                .is_some_and(|s| !s.trim().is_empty() && !s.contains(char::is_control)),
            "Invalid OIDC credential"
        );
    }
    // Only add missing mappings. Never silently erase an existing scalar or list.
    fn section<'a>(parent: &'a mut Value, key: &str) -> Result<&'a mut Value> {
        let value = parent
            .as_object_mut()
            .context("Invalid parent")?
            .entry(key)
            .or_insert_with(|| json!({}));
        ensure!(value.is_object(), "Invalid Omni section");
        Ok(value)
    }
    let auth = section(&mut allowed, "auth")?;
    for key in ["auth0", "saml", "webauthn"] {
        section(auth, key)?["enabled"] = json!(false);
    }
    let target = section(auth, "oidc")?;
    target["enabled"] = json!(true);
    target["scopes"] = json!(["openid", "email", "profile"]);
    for key in ["providerURL", "clientID", "clientSecret"] {
        target[key] = oidc[key].clone();
    }
    let backup = section(&mut allowed, "etcdBackup")?;
    backup["s3Enabled"] = json!(true);
    backup.as_object_mut().unwrap().remove("localPath");
    ensure!(
        candidate == allowed,
        "Configuration differs from the Companion identity and S3 overlay"
    );
    Ok(())
}

fn directory(path: &Path) -> Result<&Path> {
    ensure!(
        !path.components().any(|c| c == Component::ParentDir),
        "Parent traversal is forbidden"
    );
    let dir = path.parent().context("Missing parent directory")?;
    let dir = if dir.as_os_str().is_empty() {
        Path::new(".")
    } else {
        dir
    };
    for ancestor in dir.ancestors().filter(|p| !p.as_os_str().is_empty()) {
        ensure!(
            ancestor.symlink_metadata()?.is_dir(),
            "Expected real directories without symlinks"
        );
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        ensure!(
            dir.metadata()?.mode() & 0o022 == 0,
            "Directory must not be writable by group or others"
        );
    }
    Ok(dir)
}

fn check_file(meta: &Metadata, prior: &Metadata) -> Result<()> {
    ensure!(meta.is_file(), "Expected a regular configuration file");
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        ensure!(
            meta.nlink() == 1 && meta.mode() & 0o7177 == 0,
            "Expected a private configuration file without hard links"
        );
        ensure!(
            (meta.dev(), meta.ino(), meta.uid(), meta.gid(), meta.mode())
                == (
                    prior.dev(),
                    prior.ino(),
                    prior.uid(),
                    prior.gid(),
                    prior.mode()
                ),
            "Configuration file changed"
        );
    }
    #[cfg(not(unix))]
    ensure!(prior.is_file(), "Expected a regular configuration file");
    Ok(())
}

fn read_current(path: &Path, prior: &Metadata) -> Result<Vec<u8>> {
    directory(path)?;
    check_file(&path.symlink_metadata()?, prior)?;
    let file = File::open(path)?;
    check_file(&file.metadata()?, prior)?;
    let mut bytes = Vec::new();
    file.take(LIMIT as u64 + 1).read_to_end(&mut bytes)?;
    ensure!(bytes.len() <= LIMIT, "Omni configuration exceeds 256 KiB");
    Ok(bytes)
}

fn stage(path: &Path, bytes: &[u8], owner: Option<&Metadata>) -> Result<NamedTempFile> {
    let mut temp = NamedTempFile::new_in(directory(path)?)?;
    temp.write_all(bytes)?;
    #[cfg(unix)]
    if let Some(meta) = owner {
        use std::os::unix::fs::{MetadataExt, chown};
        chown(temp.path(), Some(meta.uid()), Some(meta.gid()))?;
        temp.as_file().set_permissions(meta.permissions())?;
    }
    #[cfg(not(unix))]
    let _ = owner;
    temp.as_file().sync_all()?;
    Ok(temp)
}

fn sync_parent(path: &Path) -> Result<()> {
    #[cfg(unix)]
    File::open(directory(path)?)?.sync_all()?;
    #[cfg(not(unix))]
    let _ = path;
    Ok(())
}

pub fn apply(
    config: &Path,
    rollback: &Path,
    expected: &str,
    yaml: &str,
    restart: impl FnMut() -> Result<()>,
    healthy: impl FnMut() -> bool,
) -> Result<()> {
    ensure!(
        cfg!(target_os = "linux")
            && fs::read_to_string("/proc/thread-self/status")?
                .lines()
                .find_map(|line| line.strip_prefix("Uid:"))
                .and_then(|s| s.split_whitespace().nth(1))
                == Some("0"),
        "Host configuration replacement requires Linux root"
    );
    transaction(config, rollback, expected, yaml, restart, healthy)
}

fn transaction(
    config: &Path,
    rollback: &Path,
    expected: &str,
    yaml: &str,
    mut restart: impl FnMut() -> Result<()>,
    mut healthy: impl FnMut() -> bool,
) -> Result<()> {
    #[cfg(target_os = "linux")]
    let lock = File::open(directory(config)?)?;
    #[cfg(target_os = "linux")]
    lock.try_lock()
        .context("Cannot lock configuration directory")?;
    let meta = config.symlink_metadata()?;
    let original = read_current(config, &meta)?;
    ensure!(
        hex::encode(Sha256::digest(&original)) == expected,
        "Live configuration digest mismatch"
    );
    validate(&original, yaml)?;
    let replacement = stage(config, yaml.as_bytes(), Some(&meta))?;
    let installed = replacement.as_file().metadata()?;
    let restore = stage(config, &original, Some(&meta))?;
    stage(rollback, &original, None)?.persist_noclobber(rollback)?;
    sync_parent(rollback)?;
    ensure!(
        read_current(config, &meta)? == original,
        "Configuration changed before replacement"
    );
    replacement.persist(config)?;
    let result = sync_parent(config).and_then(|_| restart()).and_then(|_| {
        ensure!(healthy(), "Omni health check failed");
        Ok(())
    });
    ensure!(
        read_current(config, &installed)? == yaml.as_bytes(),
        "Configuration changed after replacement; refusing to overwrite"
    );
    if result.is_err() {
        restore
            .persist(config)
            .context("Could not restore original configuration")?;
        let synced = sync_parent(config);
        restart().context("Original configuration restored but restart failed")?;
        synced?;
        return result.context("Apply failed; original configuration restored and restarted");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const OLD: &str = "# exact bytes\nservices: {api: {advertisedURL: https://omni.example}}\netcdBackup: {localPath: /data, interval: 1h}\n";
    const NEW: &str = r#"
services: {api: {advertisedURL: https://omni.example}}
etcdBackup: {s3Enabled: true, interval: 1h}
auth:
  saml: {enabled: false}
  auth0: {enabled: false}
  webauthn: {enabled: false}
  oidc:
    enabled: true
    providerURL: https://issuer.example
    clientID: id
    clientSecret: secret
    scopes: [openid, email, profile]
"#;

    fn fixture(test: impl FnOnce(&Path, &Path, &str)) {
        let dir = tempfile::tempdir().unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(dir.path(), fs::Permissions::from_mode(0o700)).unwrap();
        }
        let config = dir.path().join("config.yaml");
        let rollback = dir.path().join("rollback.yaml");
        stage(&config, OLD.as_bytes(), None)
            .unwrap()
            .persist(&config)
            .unwrap();
        test(&config, &rollback, &hex::encode(Sha256::digest(OLD)));
    }

    #[test]
    fn only_reviewed_fields() {
        validate(OLD.as_bytes(), NEW).unwrap();
        for (from, to) in [
            ("issuer.example", "issuer.example?x"),
            ("issuer.example", "issuer.example/a/.."),
            ("https://issuer", "http://issuer"),
            ("omni.example", "elsewhere.example"),
            ("clientID: id", "clientID: id\n    extra: true"),
            ("clientSecret: secret", "clientSecret: ''"),
            ("profile", "admin"),
            ("s3Enabled: true", "s3Enabled: true, localPath: null"),
            ("interval: 1h", "interval: 2h"),
            ("enabled: false", "enabled: true"),
            ("enabled: true", "enabled: false"),
            ("clientID: id", "clientID: id\n    clientID: id"),
        ] {
            assert!(
                validate(OLD.as_bytes(), &NEW.replace(from, to)).is_err(),
                "{from}"
            );
        }
    }

    #[test]
    fn snapshots_before_restart_and_checks_once() {
        fixture(|config, rollback, digest| {
            let mut checks = 0;
            transaction(
                config,
                rollback,
                digest,
                NEW,
                || {
                    assert_eq!(fs::read_to_string(rollback)?, OLD);
                    assert_eq!(fs::read_to_string(config)?, NEW);
                    Ok(())
                },
                || {
                    checks += 1;
                    true
                },
            )
            .unwrap();
            assert_eq!(checks, 1);
            assert_eq!(fs::read_to_string(config).unwrap(), NEW);
        });
    }

    #[test]
    fn stale_digest_and_existing_backup_leave_files_untouched() {
        fixture(|config, rollback, digest| {
            let attempt = |d: &str| transaction(config, rollback, d, NEW, || panic!(), || panic!());
            assert!(attempt(&digest.to_uppercase()).is_err());
            assert!(!rollback.exists());
            fs::write(rollback, "prior").unwrap();
            assert!(attempt(digest).is_err());
            assert_eq!(fs::read_to_string(rollback).unwrap(), "prior");
            assert_eq!(fs::read_to_string(config).unwrap(), OLD);
        });
    }

    #[test]
    fn restart_or_health_failure_restores_and_restarts() {
        for initial_failure in [true, false] {
            fixture(|config, rollback, digest| {
                let mut calls = 0;
                let mut checks = 0;
                assert!(
                    transaction(
                        config,
                        rollback,
                        digest,
                        NEW,
                        || {
                            calls += 1;
                            if calls == 2 {
                                assert_eq!(fs::read_to_string(config)?, OLD);
                            }
                            ensure!(calls != 1 || !initial_failure, "restart failed");
                            Ok(())
                        },
                        || {
                            checks += 1;
                            false
                        }
                    )
                    .is_err()
                );
                assert_eq!((calls, checks), (2, i32::from(!initial_failure)));
                assert_eq!(fs::read_to_string(rollback).unwrap(), OLD);
            });
        }
    }

    #[test]
    fn intervening_write_blocks_restore() {
        fixture(|config, rollback, digest| {
            let mut calls = 0;
            assert!(
                transaction(
                    config,
                    rollback,
                    digest,
                    NEW,
                    || {
                        calls += 1;
                        fs::write(config, "external")?;
                        Ok(())
                    },
                    || false
                )
                .is_err()
            );
            assert_eq!(calls, 1);
            assert_eq!(fs::read_to_string(config).unwrap(), "external");
            assert_eq!(fs::read_to_string(rollback).unwrap(), OLD);
        });
    }

    #[cfg(unix)]
    #[test]
    fn refuses_links_and_exposed_secrets() {
        use std::os::unix::fs::{PermissionsExt, symlink};
        fixture(|config, rollback, digest| {
            let link = config.with_extension("link");
            symlink(config, &link).unwrap();
            let attempt =
                |path: &Path| transaction(path, rollback, digest, NEW, || panic!(), || panic!());
            assert!(attempt(&link).is_err());
            fs::set_permissions(config, fs::Permissions::from_mode(0o644)).unwrap();
            assert!(attempt(config).is_err());
            assert!(!rollback.exists());
        });
    }
}
