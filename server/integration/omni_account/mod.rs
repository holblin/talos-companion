//! Dedicated Omni automation credential. No general-purpose command interface.
use super::{omni, omni_backup};
use crate::{access::connections, runtime::model::*, storage::backup_format};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde::{Deserialize, Serialize};
use std::{io::Write, process::Stdio, time::Duration};
use time::{OffsetDateTime, format_description::well_known::Rfc3339};

pub(super) const FILE: &str = "omni-reader.age";
const NAME: &str = "companion-automation";
const DAY: u64 = 86400;
#[derive(Serialize, Deserialize, Default)]
#[serde(deny_unknown_fields)]
pub(super) struct Credential {
    pub endpoint: String,
    pub key: String,
    #[serde(default)]
    pub rotation: Option<Rotation>,
}
#[derive(Serialize, Deserialize)]
pub(super) struct Rotation {
    pub expires: u64,
    id: String,
    issuer: String,
}

pub(super) fn target() -> String {
    omni::origin(&connections::settings().omni_origin).unwrap_or_default()
}
fn dedicated(key: &str) -> bool {
    STANDARD
        .decode(key)
        .ok()
        .and_then(|b| serde_json::from_slice::<serde_json::Value>(&b).ok())
        .is_some_and(|v| {
            v["name"] == NAME
                && v["pgp_key"]
                    .as_str()
                    .is_some_and(|p| p.starts_with("-----BEGIN PGP PRIVATE KEY BLOCK-----"))
        })
}
fn account_keys(output: &str) -> Result<Vec<(String, u64)>> {
    let mut result = Vec::new();
    let mut active = false;
    for line in output.lines() {
        let parts: Vec<_> = line.split_whitespace().collect();
        if parts.is_empty() {
            continue;
        }
        if !line.starts_with(char::is_whitespace) {
            active = parts[0] == NAME && parts.get(1) == Some(&"Admin");
        }
        if active {
            let Some([id, _, _, expiry]) = parts.last_chunk::<4>() else {
                return Err(bad("Unexpected Omni key list."));
            };
            if id.len() < 8 || !id.bytes().all(|b| b.is_ascii_hexdigit()) {
                return Err(bad("Unexpected Omni public key ID."));
            }
            let expires = OffsetDateTime::parse(expiry, &Rfc3339)
                .ok()
                .and_then(|v| u64::try_from(v.unix_timestamp()).ok())
                .ok_or_else(|| bad("Unexpected Omni key expiration."))?;
            result.push((id.to_string(), expires));
        }
    }
    Ok(result)
}

async fn cli(app: &App, c: &Credential, args: &[&str]) -> Result<String> {
    if c.endpoint != target() || !dedicated(&c.key) {
        return Err(bad("Check the companion-automation key and Omni address."));
    }
    let dir = tempfile::tempdir_in(&app.data).map_err(anyhow::Error::from)?;
    let mut cmd = omni_backup::client(dir.path(), &c.endpoint, &c.key);
    cmd.arg("serviceaccount").args(args).stdout(Stdio::piped());
    let output = tokio::time::timeout(Duration::from_secs(30), cmd.output())
        .await
        .ok()
        .and_then(|r| r.ok())
        .filter(|o| o.status.success())
        .ok_or_else(|| {
            bad("Omni could not confirm service account access. Check Admin permissions and TLS.")
        })?;
    String::from_utf8(output.stdout).map_err(|_| bad("Unexpected Omni response."))
}
async fn keys(app: &App, c: &Credential) -> Result<Vec<(String, u64)>> {
    account_keys(&cli(app, c, &["list"]).await?)
}
pub(super) async fn enroll(app: &App, c: &mut Credential) -> Result<()> {
    let mut registered = keys(app, c).await?;
    if registered.len() != 1 || registered[0].1 <= now() {
        return Err(bad(
            "Use a dedicated companion-automation Admin account with exactly one valid key.",
        ));
    }
    let (id, expires) = registered.remove(0);
    c.rotation = Some(Rotation {
        id,
        expires,
        issuer: app.issuer(),
    });
    Ok(())
}
pub(super) async fn load(app: &App) -> Result<Credential> {
    let path = app.data.join(FILE);
    let pass = app.backup_passphrase.clone();
    let c = tokio::task::spawn_blocking(move || -> anyhow::Result<Credential> {
        let reader = backup_format::decrypt(std::fs::File::open(path)?, &pass)?;
        Ok(serde_json::from_reader(reader)?)
    })
    .await
    .map_err(anyhow::Error::from)?
    .map_err(|_| bad("Reconnect the Omni service account."))?;
    if c.endpoint.is_empty()
        || c.endpoint != target()
        || c.rotation
            .as_ref()
            .is_some_and(|r| r.issuer != app.issuer() || !dedicated(&c.key))
    {
        return Err(bad(
            "Omni address or issuer changed. Reconnect the account.",
        ));
    }
    Ok(c)
}
pub(super) async fn store(app: &App, c: Credential) -> Result<()> {
    let data = app.data.clone();
    let pass = app.backup_passphrase.clone();
    let endpoint = c.endpoint.clone();
    let issuer = app.issuer();
    let tmp = tokio::task::spawn_blocking(move || -> anyhow::Result<_> {
        let mut tmp = tempfile::NamedTempFile::new_in(data)?;
        let mut writer = backup_format::encrypt(&mut tmp, &pass)?;
        writer.write_all(&serde_json::to_vec(&c)?)?;
        writer.finish()?;
        tmp.as_file().sync_all()?;
        Ok(tmp)
    })
    .await
    .map_err(anyhow::Error::from)??;
    if endpoint != target() || issuer != app.issuer() {
        return Err(bad("Address changed. Reconnect the account."));
    }
    tmp.persist(app.data.join(FILE))
        .map_err(anyhow::Error::from)?;
    #[cfg(unix)]
    std::fs::File::open(&app.data)
        .and_then(|d| d.sync_all())
        .map_err(anyhow::Error::from)?;
    Ok(())
}
pub async fn shared(app: &App) -> Result<String> {
    let c = load(app).await?;
    if !c.rotation.is_some_and(|r| r.expires > now()) {
        return Err(bad("Reconnect Omni automation on Overview."));
    }
    Ok(c.key)
}
pub fn exists(app: &App) -> bool {
    app.data.join(FILE).is_file()
}

fn replacement(output: &str) -> Result<String> {
    output
        .lines()
        .find_map(|s| s.strip_prefix("OMNI_SERVICE_ACCOUNT_KEY="))
        .filter(|k| dedicated(k))
        .map(str::to_owned)
        .ok_or_else(|| bad("Unexpected renewal response."))
}
fn due(expires: u64, at: u64) -> bool {
    expires > at && expires - at <= 30 * DAY
}
fn verified_key(mut rows: Vec<(String, u64)>, old: &Rotation) -> Option<(String, u64)> {
    if rows.len() != 2 || !rows.contains(&(old.id.clone(), old.expires)) {
        return None;
    }
    rows.retain(|(id, expires)| id != &old.id && *expires > old.expires);
    rows.pop()
}
async fn rotate(app: &App) -> Result<()> {
    let Ok(_guard) = app.backup_lock.try_lock() else {
        return Ok(());
    };
    if !exists(app) {
        return Ok(());
    }
    let c = load(app).await?;
    let Some(old) = &c.rotation else {
        return Ok(());
    };
    if !due(old.expires, now()) {
        return Ok(());
    }
    let current = keys(app, &c).await?;
    if current != [(old.id.clone(), old.expires)] {
        return Err(bad("Resolve unexpected Omni keys before renewal."));
    }
    let key = replacement(&cli(app, &c, &["renew", NAME, "--ttl", "8760h"]).await?)?;
    let mut next = Credential {
        endpoint: c.endpoint,
        key,
        rotation: None,
    };
    // The service account status resource is reconciled asynchronously.
    let mut candidate = None;
    for attempt in 0..6 {
        if attempt > 0 {
            tokio::time::sleep(Duration::from_secs(2)).await;
        }
        if let Ok(rows) = keys(app, &next).await {
            candidate = verified_key(rows, old);
            if candidate.is_some() {
                break;
            }
        }
    }
    let (id, expires) = candidate.ok_or_else(|| bad("Could not verify replacement."))?;
    if old.issuer != app.issuer() {
        return Err(bad("Issuer changed during renewal."));
    }
    next.rotation = Some(Rotation {
        id,
        expires,
        issuer: old.issuer.clone(),
    });
    store(app, next).await?;
    let saved = load(app).await?;
    if !saved
        .rotation
        .as_ref()
        .is_some_and(|r| r.expires == expires && r.id != old.id)
    {
        return Err(bad("Could not verify stored renewal."));
    }
    cli(app, &saved, &["revoke-key", NAME, &old.id]).await?;
    Ok(())
}

pub async fn run(app: &App) {
    loop {
        if rotate(app).await.is_err() {
            tracing::warn!(
                "Omni key check failed. Review companion-automation in Omni and reconnect if needed."
            );
        }
        tokio::time::sleep(Duration::from_secs(6 * 3600)).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn verify_replacement_before_revocation() {
        let old = Rotation {
            id: "original".into(),
            expires: 100,
            issuer: String::new(),
        };
        let previous = (old.id.clone(), old.expires);
        let new = ("next".to_owned(), 200);
        assert_eq!(
            verified_key(vec![previous.clone(), new.clone()], &old),
            Some(new.clone())
        );
        assert!(verified_key(vec![previous.clone()], &old).is_none());
        assert!(verified_key(vec![new.clone()], &old).is_none());
        assert!(verified_key(vec![previous.clone(), new.clone(), new], &old).is_none());
        assert!(verified_key(vec![previous, ("short".into(), 99)], &old).is_none());
    }
    #[test]
    fn renew_window() {
        assert!(due(31 * DAY, DAY));
        assert!(!due(31 * DAY, DAY - 1));
        assert!(!due(DAY, DAY));
    }
    #[test]
    fn parse_only_dedicated_admin() {
        let rows = "NAME ROLE LAST ACTIVE PUBLIC KEY ID KEY CREATED KEY LAST ACTIVE EXPIRATION\ncompanion-automation Admin Never abcd1234 - Never 2030-01-01T00:00:00Z\n   11111111 - Never 2031-01-01T00:00:00Z\nother Admin Never 22222222 - Never 2033-01-01T00:00:00Z";
        assert_eq!(
            account_keys(rows).unwrap_or_else(|e| panic!("{}", e.1)),
            vec![
                ("abcd1234".into(), 1893456000),
                ("11111111".into(), 1924992000)
            ]
        );
        assert!(
            account_keys(&rows.replace("Admin", "Reader"))
                .unwrap_or_else(|e| panic!("{}", e.1))
                .is_empty()
        );
        assert!(account_keys(&rows.replace("abcd1234", "--flag")).is_err());
    }
    #[test]
    fn validate_generated_identity() {
        let key = STANDARD.encode(
            r#"{"name":"companion-automation","pgp_key":"-----BEGIN PGP PRIVATE KEY BLOCK-----"}"#,
        );
        assert_eq!(
            replacement(&format!(
                "OMNI_ENDPOINT=https://omni.test\nOMNI_SERVICE_ACCOUNT_KEY={key}\n"
            ))
            .unwrap_or_else(|e| panic!("{}", e.1)),
            key
        );
        assert!(replacement("OMNI_SERVICE_ACCOUNT_KEY=bad").is_err());
    }
}
