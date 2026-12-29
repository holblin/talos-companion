use super::{omni, omni_backup};
use crate::{access::connections, storage::backup_format};
use crate::{identity::auth, runtime::model::*};
use axum::{Json, extract::State, http::HeaderMap};
use semver::Version;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::io::Write;
use std::{collections::BTreeMap, process::Stdio, time::Duration};

type Resources = BTreeMap<String, Value>;

#[derive(Deserialize)]
struct Resource {
    metadata: Metadata,
    spec: Value,
}
#[derive(Deserialize)]
struct Metadata {
    id: String,
}

// omnictl emits consecutive JSON objects with YAML field names.
fn parse(bytes: &[u8]) -> Result<Resources> {
    serde_json::Deserializer::from_slice(bytes)
        .into_iter::<Resource>()
        .map(|item| {
            item.map(|r| (r.metadata.id, r.spec))
                .map_err(|_| bad("Unexpected cluster data from Omni."))
        })
        .collect()
}

async fn read(app: &App, endpoint: &str, key: &str, kind: &str) -> Result<Resources> {
    let dir = tempfile::tempdir_in(&app.data).map_err(anyhow::Error::from)?;
    let mut cmd = omni_backup::client(dir.path(), endpoint, key);
    cmd.args(["get", kind, "-o", "json"]).stdout(Stdio::piped());
    let output = tokio::time::timeout(Duration::from_secs(20), cmd.output())
        .await
        .map_err(|_| bad("Omni timed out. Check the reader endpoint."))?
        .map_err(|_| bad("The bundled Omni client is unavailable."))?;
    if !output.status.success() {
        return Err(bad(
            "Cannot read Omni clusters. Check the Reader key, endpoint and TLS trust.",
        ));
    }
    parse(&output.stdout)
}

fn version(s: &str) -> Option<Version> {
    Version::parse(s.trim_start_matches('v')).ok()
}

fn component(configured: &Value, status: Option<&Value>) -> Value {
    let spec = status.unwrap_or(&Value::Null);
    let last = spec["lastupgradeversion"]
        .as_str()
        .filter(|s| !s.is_empty());
    let current = last
        .or_else(|| configured.as_str())
        .filter(|s| !s.is_empty());
    let mut update = None;
    // Both Omni upgrade enums use the same numeric phase values.
    let phase = match spec["phase"].as_u64() {
        Some(1 | 4 | 5) => Some("Upgrading"),
        Some(2) => Some("Done"),
        Some(3) => Some("Failed"),
        _ => spec["phase"].as_str(),
    };
    let state = match (phase, last.and_then(version)) {
        (Some("Upgrading" | "Reverting" | "UpdatingMachineSchematics"), _) => "busy",
        (Some("Failed"), _) => "failed",
        (Some("Done"), Some(base)) => {
            let candidates = spec["upgradeversions"].as_array();
            let mut invalid = !spec["upgradeversions"].is_null() && candidates.is_none();
            update = candidates
                .into_iter()
                .flatten()
                .filter_map(|v| {
                    let parsed = v.as_str().and_then(version);
                    invalid |= parsed.is_none();
                    parsed
                })
                .filter(|v| v.cmp_precedence(&base).is_gt())
                .max()
                .map(|v| v.to_string());
            if update.is_some() {
                "available"
            } else if invalid {
                "unknown"
            } else {
                "current"
            }
        }
        _ => "unknown",
    };
    json!({"version":current,"configured":last.is_none(),"state":state,"update":update})
}

const FILE: &str = "omni-reader.age";

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Reader {
    endpoint: String,
    key: String,
}

fn target() -> String {
    omni::origin(&connections::settings().omni_origin).unwrap_or_default()
}

fn environment() -> Option<Reader> {
    let endpoint = std::env::var("OMNI_READER_ENDPOINT").unwrap_or_default();
    let key = std::env::var("OMNI_READER_KEY").unwrap_or_default();
    (!key.trim().is_empty()).then_some(Reader { endpoint, key })
}

fn valid(reader: &Reader, endpoint: &str) -> bool {
    !endpoint.is_empty()
        && reader.endpoint == endpoint
        && !reader.key.is_empty()
        && reader.key.len() <= 32768
        && !reader.key.contains(['\0', '\r', '\n', ' '])
        && !reader.key.starts_with("OMNI_SERVICE_ACCOUNT_KEY=")
}

pub async fn save(
    State(app): State<App>,
    headers: HeaderMap,
    Json(mut reader): Json<Reader>,
) -> Result<Json<Value>> {
    auth::csrf(&app, &headers)?;
    auth::admin(&app, &headers).await?;
    let _guard = app
        .backup_lock
        .try_lock()
        .map_err(|_| bad("Another operation is running."))?;
    if environment().is_some() {
        return Err(bad("Reader access is managed by the container."));
    }
    let path = app.data.join(FILE);
    if reader.key.is_empty() && reader.endpoint.is_empty() {
        match std::fs::remove_file(path) {
            Ok(()) => {}
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => return Err(anyhow::Error::from(e).into()),
        }
    } else {
        reader.key = reader.key.trim().to_owned();
        if !valid(&reader, &target()) {
            return Err(bad(
                "Check the saved Omni address and enter only the Reader key.",
            ));
        }
        read(
            &app,
            &reader.endpoint,
            &reader.key,
            "Clusters.omni.sidero.dev",
        )
        .await?;
        let pass = app.backup_passphrase.clone();
        let endpoint = reader.endpoint.clone();
        let tmp = tokio::task::spawn_blocking(move || -> anyhow::Result<_> {
            let mut tmp = tempfile::NamedTempFile::new_in(path.parent().unwrap())?;
            let mut writer = backup_format::encrypt(&mut tmp, &pass)?;
            writer.write_all(&serde_json::to_vec(&reader)?)?;
            writer.finish()?;
            tmp.as_file().sync_all()?;
            Ok(tmp)
        })
        .await
        .map_err(anyhow::Error::from)??;
        auth::admin(&app, &headers).await?;
        if endpoint != target() {
            return Err(bad("Omni address changed. Review it again."));
        }
        tmp.persist(app.data.join(FILE))
            .map_err(anyhow::Error::from)?;
    }
    Ok(Json(json!({"ok":true})))
}

pub async fn list(State(app): State<App>, headers: HeaderMap) -> Result<Json<Value>> {
    auth::admin(&app, &headers).await?;
    let endpoint = target();
    let managed = environment();
    let editable = managed.is_none();
    let reader = if let Some(mut env) = managed {
        env.endpoint = omni::origin(if env.endpoint.is_empty() {
            return Err(bad("Set the endpoint for the container Reader key."));
        } else {
            &env.endpoint
        })?;
        env
    } else {
        let path = app.data.join(FILE);
        if !path.try_exists().map_err(anyhow::Error::from)? {
            return Ok(Json(
                json!({"configured":false,"endpoint":endpoint,"saved":false}),
            ));
        }
        let pass = app.backup_passphrase.clone();
        let saved = tokio::task::spawn_blocking(move || -> anyhow::Result<Reader> {
            let stream = backup_format::decrypt(std::fs::File::open(path)?, &pass)?;
            Ok(serde_json::from_reader(stream)?)
        })
        .await
        .map_err(anyhow::Error::from)?;
        match saved {
            Ok(r) if valid(&r, &endpoint) => r,
            _ => {
                return Ok(Json(
                    json!({"configured":false,"endpoint":endpoint,"saved":true,"error":"Omni address or encryption settings changed. Reconnect the Reader account."}),
                ));
            }
        }
    };
    let endpoint = reader.endpoint;
    let key = reader.key;
    let fetch = |kind| read(&app, &endpoint, key.trim(), kind);
    let (clusters, talos, kubernetes) = tokio::join!(
        fetch("Clusters.omni.sidero.dev"),
        fetch("TalosUpgradeStatuses.omni.sidero.dev"),
        fetch("KubernetesUpgradeStatuses.omni.sidero.dev")
    );
    let clusters = match clusters {
        Ok(c) => c,
        Err(e) if editable => {
            return Ok(Json(
                json!({"configured":false,"endpoint":endpoint,"saved":true,"error":e.1}),
            ));
        }
        Err(e) => return Err(e),
    };
    let rows = clusters.into_iter().map(|(id, spec)| json!({
        "name":id,
        "talos":component(&spec["talosversion"], talos.as_ref().ok().and_then(|m|m.get(&id))),
        "kubernetes":component(&spec["kubernetesversion"], kubernetes.as_ref().ok().and_then(|m|m.get(&id)))
    })).collect::<Vec<_>>();
    Ok(Json(
        json!({"configured":true,"saved":editable,"endpoint":endpoint,"clusters":rows}),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saved_reader_is_pinned_and_requires_a_single_key() {
        let mut reader = Reader {
            endpoint: "https://omni.test".into(),
            key: "example".into(),
        };
        assert!(valid(&reader, "https://omni.test"));
        assert!(!valid(&reader, "https://other.test"));
        for invalid in [
            "",
            "export KEY=value",
            "OMNI_SERVICE_ACCOUNT_KEY=value",
            "a\nb",
        ] {
            reader.key = invalid.into();
            assert!(!valid(&reader, "https://omni.test"));
        }
    }

    #[test]
    fn reads_stream_and_ignores_downgrades() {
        let rows = parse(br#"{"metadata":{"id":"b"},"spec":{}}
        {"metadata":{"id":"a"},"spec":{"phase":2,"lastupgradeversion":"v1.9.8","upgradeversions":["1.10.1","1.8.0","1.9.9"]}}"#).unwrap_or_else(|_|panic!("invalid stream"));
        assert_eq!(rows.len(), 2);
        let result = component(&json!("1.11.0"), rows.get("a"));
        assert_eq!(result["version"], "v1.9.8");
        assert_eq!(result["update"], "1.10.1");
        assert!(parse(b"invalid").is_err());
    }

    #[test]
    fn only_completed_checks_can_report_current() {
        let mut spec =
            json!({"phase":"Done","lastupgradeversion":"1.31.2","upgradeversions":["1.30.1"]});
        assert_eq!(component(&Value::Null, Some(&spec))["state"], "current");
        spec["phase"] = json!("Upgrading");
        assert_eq!(component(&Value::Null, Some(&spec))["state"], "busy");
        let missing = component(&json!("1.32.0"), None);
        assert_eq!(missing["state"], "unknown");
        assert_eq!(missing["configured"], true);
    }
}
