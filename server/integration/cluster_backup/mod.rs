//! Request manual etcd backups. Only subsequent uploads can prove completion.
use super::omni;
use crate::runtime::model::{App, Result, bad};
use serde::Deserialize;
use serde_json::json;
use std::{
    collections::{BTreeSet, HashSet},
    io::Write,
    path::Path,
    process::Stdio,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio::{io::AsyncReadExt, process::Command, time::timeout};
use uuid::Uuid;

const CLUSTERS: &str = "Clusters.omni.sidero.dev";
const UUIDS: &str = "ClusterUUIDs.omni.sidero.dev";
const LIMIT: u64 = 8 * 1024 * 1024;
const INVENTORY: &str =
    "Omni must report a complete, nonempty list of running clusters with unique UUIDs.";
const FAILED: &str = "Omni did not confirm all backup requests. Check access, TLS and cluster backups before retrying.";

fn command(dir: &Path, target: &str, key: &str) -> Command {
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

async fn list(mut cmd: Command, kind: &str) -> Result<Vec<u8>> {
    let mut child = cmd
        .args(["get", kind, "-o", "json"])
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|_| bad(FAILED))?;
    let mut bytes = Vec::new();
    child
        .stdout
        .take()
        .ok_or_else(|| bad(FAILED))?
        .take(LIMIT + 1)
        .read_to_end(&mut bytes)
        .await
        .map_err(|_| bad(FAILED))?;
    if bytes.len() as u64 > LIMIT || !child.wait().await.map_err(|_| bad(FAILED))?.success() {
        return Err(bad(FAILED));
    }
    Ok(bytes)
}

#[derive(Deserialize)]
struct Resource {
    metadata: Metadata,
    spec: Spec,
}

#[derive(Deserialize)]
struct Metadata {
    id: String,
    namespace: String,
    #[serde(rename = "type")]
    kind: String,
    phase: String,
}

#[derive(Deserialize)]
struct Spec {
    uuid: Option<Uuid>,
}

// omnictl writes successive pretty-printed objects, with no enclosing array.
fn resources<'a>(bytes: &'a [u8], kind: &'a str) -> impl Iterator<Item = Result<Resource>> + 'a {
    serde_json::Deserializer::from_slice(bytes)
        .into_iter::<Resource>()
        .map(move |item| {
            let item = item.map_err(|_| bad(INVENTORY))?;
            let m = &item.metadata;
            if m.kind != kind
                || m.namespace != "default"
                || m.phase != "running"
                || m.id.is_empty()
                || m.id.trim() != m.id
                || m.id.contains(char::is_control)
            {
                return Err(bad(INVENTORY));
            }
            Ok(item)
        })
}

fn inventory(clusters: &[u8], ids: &[u8]) -> Result<Vec<(String, String)>> {
    let mut names = BTreeSet::new();
    for cluster in resources(clusters, CLUSTERS) {
        if !names.insert(cluster?.metadata.id) {
            return Err(bad(INVENTORY));
        }
    }
    let mut seen = HashSet::new();
    let mut pairs = Vec::new();
    for resource in resources(ids, UUIDS) {
        let resource = resource?;
        let name = resource.metadata.id;
        let uuid = resource.spec.uuid.ok_or_else(|| bad(INVENTORY))?;
        if !names.remove(&name) || uuid.is_nil() || !seen.insert(uuid) {
            return Err(bad(INVENTORY));
        }
        pairs.push((uuid.to_string(), name));
    }
    if pairs.is_empty() || !names.is_empty() {
        return Err(bad(INVENTORY));
    }
    pairs.sort_unstable();
    Ok(pairs)
}

fn documents(clusters: &[(String, String)], now: Duration) -> String {
    let mut yaml = String::new();
    for (_, name) in clusters {
        // COSI decodes Go YAML field names and the protobuf Timestamp struct.
        let resource = json!({
            "metadata": {"namespace":"ephemeral","type":"EtcdManualBackups.omni.sidero.dev","id":name},
            "spec": {"backupat":{"seconds":now.as_secs(),"nanos":now.subsec_nanos()}}
        });
        yaml.push_str("---\n");
        yaml.push_str(&resource.to_string());
        yaml.push('\n');
    }
    yaml
}

pub async fn request(app: &App, target: &str, key: &str) -> Result<Vec<(String, String)>> {
    if omni::origin(target)? != target
        || key.trim().is_empty()
        || key.len() > 32768
        || key.contains(['\0', '\r', '\n'])
    {
        return Err(bad("Check the Omni origin and service account key."));
    }
    let dir = tempfile::Builder::new()
        .prefix(".omni-api-")
        .tempdir_in(&app.data)
        .map_err(anyhow::Error::from)?;
    let client = || command(dir.path(), target, key.trim());
    timeout(Duration::from_secs(35), async {
        let (clusters, ids) = tokio::try_join!(list(client(), CLUSTERS), list(client(), UUIDS))?;
        let pairs = inventory(&clusters, &ids)?;
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|_| bad(FAILED))?;
        let mut file = tempfile::Builder::new()
            .suffix(".yaml")
            .tempfile_in(dir.path())
            .map_err(anyhow::Error::from)?;
        file.write_all(documents(&pairs, now).as_bytes())
            .map_err(anyhow::Error::from)?;
        let path = file.into_temp_path();
        if !client()
            .args(["apply", "-f"])
            .arg(&path)
            .status()
            .await
            .map_err(|_| bad(FAILED))?
            .success()
        {
            return Err(bad(FAILED));
        }
        Ok(pairs)
    })
    .await
    .map_err(|_| bad(FAILED))?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn row(kind: &str, name: &str, uuid: Option<Uuid>) -> String {
        json!({
            "metadata":{"type":kind,"namespace":"default","phase":"running","id":name},
            "spec":{"uuid":uuid}
        })
        .to_string()
    }

    #[test]
    fn joins_streams_by_name_and_rejects_incomplete_or_ambiguous_inventory() {
        let a = Uuid::new_v4();
        let b = Uuid::new_v4();
        let first = row(CLUSTERS, "first", None);
        let clusters = format!("{first}\n{}", row(CLUSTERS, "second", None));
        let id = row(UUIDS, "first", Some(a));
        let ids = format!("{}\n{id}", row(UUIDS, "second", Some(b)));
        let parse = |c: &str, i: &str| inventory(c.as_bytes(), i.as_bytes());
        let mut expected = vec![
            (a.to_string(), "first".into()),
            (b.to_string(), "second".into()),
        ];
        expected.sort();
        assert_eq!(parse(&clusters, &ids).ok(), Some(expected));
        assert!(parse("", "").is_err());
        assert!(parse(&first, &ids).is_err());
        assert!(parse(&clusters, &id).is_err());
        assert!(parse(&clusters, &ids.replace(&b.to_string(), &a.to_string())).is_err());
        assert!(parse(&clusters, &ids.replace("second", "first")).is_err());
        assert!(parse(&clusters, &ids.replace(&b.to_string(), "invalid")).is_err());
        assert!(parse(&clusters.replace("running", "tearingDown"), &ids).is_err());
        assert!(parse(&clusters, &format!("{ids} garbage")).is_err());
    }

    #[test]
    fn generates_one_fixed_ephemeral_request_per_cluster() {
        let pairs = vec![("a".into(), "first".into()), ("b".into(), "second".into())];
        let yaml = documents(&pairs, Duration::new(1700000000, 123));
        let resources = serde_yaml_ng::Deserializer::from_str(&yaml)
            .map(|doc| serde_json::Value::deserialize(doc).unwrap())
            .collect::<Vec<_>>();
        assert_eq!(resources.len(), 2);
        for (resource, (_, name)) in resources.iter().zip(pairs) {
            assert_eq!(
                *resource,
                json!({
                    "metadata":{"type":"EtcdManualBackups.omni.sidero.dev","namespace":"ephemeral","id":name},
                    "spec":{"backupat":{"seconds":1700000000,"nanos":123}}
                })
            );
        }
    }

    #[test]
    fn credentials_stay_in_child_environment() {
        let cmd = command(Path::new("private"), "https://omni.example", "test-only");
        assert_eq!(cmd.as_std().get_args().count(), 0);
        assert!(
            cmd.as_std()
                .get_envs()
                .any(|(k, v)| k == "OMNI_SERVICE_ACCOUNT_KEY" && v == Some("test-only".as_ref()))
        );
    }
}
