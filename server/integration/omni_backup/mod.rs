//! The only permitted Omni mutation is the fixed S3 destination resource.
use super::{endpoint_checks, omni};
use crate::{identity::auth, runtime::model::*, storage::evidence};
use axum::{Json, extract::State, http::HeaderMap};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{io::Write, path::Path, process::Stdio, time::Duration};
use tokio::process::Command;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Approval {
    id: String,
    target: String,
    issuer: String,
    confirmed: bool,
    key: String,
}

pub(super) fn client(dir: &Path, target: &str, key: &str) -> Command {
    let mut cmd = Command::new("/usr/local/bin/omnictl");
    cmd.env_clear()
        .env("HOME", dir)
        .env("TMPDIR", dir)
        .env("OMNI_ENDPOINT", target)
        .env("OMNI_SERVICE_ACCOUNT_KEY", key)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true);
    let ca = crate::access::connections::private_dir().join("origin-ca.crt");
    if ca.is_file() {
        cmd.env("SSL_CERT_FILE", ca);
    }
    cmd
}

fn command(dir: &Path, target: &str, key: &str) -> Command {
    let mut cmd = client(dir, target, key);
    cmd.args(["apply", "-f"]).arg(dir.join("s3.yaml"));
    cmd
}

async fn submit(data: &Path, target: &str, key: &str, resource: &Value) -> Result<()> {
    let dir = tempfile::Builder::new()
        .prefix(".omni-api-")
        .tempdir_in(data)
        .map_err(anyhow::Error::from)?;
    let mut file = tempfile::NamedTempFile::new_in(dir.path()).map_err(anyhow::Error::from)?;
    file.write_all(&serde_json::to_vec(resource).map_err(anyhow::Error::from)?)
        .map_err(anyhow::Error::from)?;
    file.persist(dir.path().join("s3.yaml"))
        .map_err(anyhow::Error::from)?;
    let mut cmd = command(dir.path(), target, key);
    let status=tokio::time::timeout(Duration::from_secs(35),cmd.status()).await
        .map_err(|_|bad("Omni timed out. Check its backup settings before retrying."))?
        .map_err(|_|bad("The bundled Omni client is unavailable. Use the downloaded S3 resource with authenticated omnictl."))?;
    if !status.success() {
        return Err(bad(
            "Omni did not confirm the update. Check the temporary Admin key, TLS trust and gRPC access to the shown address. Inspect Omni before retrying or use the downloaded S3 resource.",
        ));
    }
    Ok(())
}

pub async fn apply(
    State(app): State<App>,
    headers: HeaderMap,
    Json(a): Json<Approval>,
) -> Result<Json<Value>> {
    auth::csrf(&app, &headers)?;
    auth::admin(&app, &headers).await?;
    if !a.confirmed
        || a.key.trim().is_empty()
        || a.key.len() > 32768
        || a.key.contains(['\0', '\r', '\n'])
    {
        return Err(bad(
            "Confirm the backup destination and supply a temporary Omni Admin service account key.",
        ));
    }
    let _serial = app
        .backup_lock
        .try_lock()
        .map_err(|_| bad("Another operation is running. Wait for it to finish."))?;
    let validate = |store: &Store| -> Result<()> {
        if a.issuer != app.issuer()
            || omni::origin(&a.issuer)? != a.issuer
            || evidence::backup_target(&app, store, &a.id)? != a.target
        {
            return Err(bad(
                "The reviewed addresses changed. Refresh the recovery checks.",
            ));
        }
        Ok(())
    };
    {
        let guard = app.store.read().await;
        validate(guard.as_ref().ok_or_else(denied)?)?;
    }
    endpoint_checks::omni_reachable(&a.target,&omni::Profile::Lan).await.map_err(|_|bad("Cannot verify the Omni API address. Check the host and certificate before applying."))?;
    auth::admin(&app, &headers).await?;
    let resource = {
        let guard = app.store.read().await;
        let store = guard.as_ref().ok_or_else(denied)?;
        validate(store)?;
        omni::backup_resource(store, &a.issuer)
    };
    submit(&app.data, &a.target, a.key.trim(), &resource).await?;
    evidence::backup_applied(&app, &a.id)?;
    Ok(Json(json!({"ok":true})))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fixed_resource_and_no_key_in_arguments() {
        let cmd = command(Path::new("private"), "https://omni.example", "test-only");
        let args = cmd.as_std().get_args().collect::<Vec<_>>();
        assert_eq!(args.len(), 3);
        assert_eq!(args[0], "apply");
        assert_eq!(args[1], "-f");
        assert_eq!(args[2], Path::new("private").join("s3.yaml"));
        assert!(serde_json::from_value::<Approval>(json!({"id":"id","target":"https://example.org","issuer":"https://receiver.test","key":"fake","confirmed":true,"resource":{}})).is_err());
    }
}
