//! Installation-local observations. Never carry proof of a working route across a restore.
use crate::{
    identity::auth,
    integration::{endpoint_checks, omni::Profile},
    runtime::model::*,
    storage::retention,
};
use axum::{
    Json,
    extract::{Multipart, State},
    http::HeaderMap,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{collections::BTreeMap, io::Write, path::Path, sync::Mutex};

const FILE: &str = "recovery-evidence.json";
static WRITER: Mutex<()> = Mutex::new(());

type Times = BTreeMap<String, u64>;

#[derive(Serialize, Deserialize, Clone)]
pub struct Archive {
    pub name: String,
    pub at: u64,
    pub snapshots: Times,
    #[serde(default)]
    pub members: Option<BTreeMap<String, String>>,
    #[serde(default)]
    pub host_capture: bool,
    pub bytes: u64,
    pub digest: String,
    pub read_at: Option<u64>,
}

#[derive(Default, Serialize, Deserialize)]
pub struct Outcome {
    pub completed: Option<Archive>,
    pub completed_at: Option<u64>,
    pub attempted_at: u64,
    pub scheduled: bool,
    pub warning: Option<String>,
    pub target: String,
}

#[derive(Serialize, Deserialize)]
struct Review {
    id: String,
    mode: String,
    issuer: String,
    callback: String,
    origin: String,
    #[serde(default)]
    api_origin: String,
    #[serde(default)]
    backup_applied: Option<u64>,
    profile: Profile,
    generated_at: u64,
    checked_at: Option<u64>,
    reachable: Option<bool>,
    login: Option<u64>,
    rehearsal: Option<u64>,
    retrieved: Option<u64>,
    expected: Option<String>,
    uploads: Times,
}

#[derive(Serialize, Deserialize)]
struct Evidence {
    #[serde(default)]
    history: BTreeMap<String, Summary>,
    max_age_hours: u32,
    outcomes: BTreeMap<String, Outcome>,
    review: Option<Review>,
    received: Times,
    #[serde(default)]
    receipts: BTreeMap<String, Receipt>,
    #[serde(default)]
    names: BTreeMap<String, String>,
}
#[derive(Serialize, Deserialize)]
struct Summary {
    host: bool,
    bytes: u64,
    snapshots: Vec<String>,
    copied: Option<String>,
}
impl Default for Evidence {
    fn default() -> Self {
        Self {
            history: BTreeMap::new(),
            max_age_hours: 48,
            outcomes: BTreeMap::new(),
            review: None,
            received: Times::new(),
            receipts: BTreeMap::new(),
            names: BTreeMap::new(),
        }
    }
}
fn load(root: &Path) -> anyhow::Result<Evidence> {
    match std::fs::read(root.join(FILE)) {
        Ok(bytes) => Ok(serde_json::from_slice(&bytes)?),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Evidence::default()),
        Err(e) => Err(e.into()),
    }
}
fn edit(root: &Path, apply: impl FnOnce(&mut Evidence) -> Result<()>) -> Result<()> {
    let _guard = WRITER.lock().unwrap_or_else(|e| e.into_inner());
    let mut data = load(root)?;
    apply(&mut data)?;
    (|| -> anyhow::Result<()> {
        let mut tmp = tempfile::NamedTempFile::new_in(root)?;
        tmp.write_all(&serde_json::to_vec(&data)?)?;
        tmp.as_file().sync_all()?;
        tmp.persist(root.join(FILE))?;
        Ok(())
    })()?;
    Ok(())
}

pub fn target(app: &App, store: &Store, destination: &str) -> String {
    let key = match destination {
        "network" => store
            .network
            .as_ref()
            .map(|c| json!([c.protocol, c.host, c.share, c.directory, c.username])),
        "drive" => Some(json!([store.drive.client_id, store.drive.folder_id])),
        "mounted" => Some(json!(app.mounted)),
        _ => return String::new(),
    };
    hex::encode(Sha256::digest(key.unwrap_or_default().to_string()))
}

// Keep the prior success on failure, and never store an upstream exception or credentials.
pub fn record(
    root: &Path,
    destination: &str,
    target: &str,
    scheduled: bool,
    archive: Option<&Archive>,
    warning: Option<&str>,
) -> bool {
    edit(root, |data| {
        let outcome = data.outcomes.entry(destination.into()).or_default();
        if outcome.target != target {
            outcome.completed = None;
            outcome.completed_at = None;
        }
        outcome.target = target.into();
        outcome.scheduled = scheduled;
        outcome.attempted_at = now();
        outcome.warning = warning.map(String::from);
        if let Some(file) = archive {
            outcome.completed = Some(file.clone());
            outcome.completed_at = Some(now());
            if let Some(members) = &file.members {
                let summary = data
                    .history
                    .entry(file.name.clone())
                    .or_insert_with(|| Summary {
                        host: file.host_capture,
                        bytes: file.bytes,
                        snapshots: members.keys().cloned().collect(),
                        copied: None,
                    });
                if destination != "local" {
                    summary.copied = Some(destination.into());
                }
                data.history.retain(|name, _| {
                    retention::recovery_name(name) && root.join("backups").join(name).is_file()
                });
            }
        }
        Ok(())
    })
    .is_ok()
}

pub fn configured(app: &App, store: &Store, mode: &str, profile: Profile) {
    let Ok(callback) = url::Url::parse(&store.redirect_uri) else {
        return;
    };
    let origin = callback.origin().ascii_serialization();
    if callback.scheme() != "https" || callback.host_str().is_none() {
        return;
    }
    if edit(&app.data, |data| {
        data.review = Some(Review {
            id: uuid::Uuid::new_v4().to_string(),
            mode: mode.into(),
            issuer: app.issuer(),
            callback: hex::encode(Sha256::digest(&store.redirect_uri)),
            api_origin: if mode == "existing" {
                crate::integration::omni::origin(
                    &crate::access::connections::settings().omni_origin,
                )
                .unwrap_or_else(|_| origin.clone())
            } else {
                origin.clone()
            },
            backup_applied: None,
            origin,
            profile,
            generated_at: now(),
            checked_at: None,
            reachable: None,
            login: None,
            rehearsal: None,
            retrieved: None,
            expected: None,
            uploads: Times::new(),
        });
        Ok(())
    })
    .is_err()
    {
        tracing::warn!("Could not record Omni configuration evidence");
    }
}

pub(crate) fn backup_target(app: &App, store: &Store, id: &str) -> Result<String> {
    let review=load(&app.data)?.review.filter(|r|r.id==id && r.current(app,store) && r.reachable==Some(true) && r.login.is_some() && !r.api_origin.is_empty())
        .ok_or_else(||bad("Review the configuration, check reachability and confirm a fresh Omni sign-in first."))?;
    crate::integration::omni::origin(&review.api_origin)
}

pub(crate) fn backup_applied(app: &App, id: &str) -> Result<()> {
    edit(&app.data, |data| {
        let r = data.review.as_mut().filter(|r| r.id == id).ok_or_else(|| {
            bad("Omni accepted the update but the review changed. Check your backup settings.")
        })?;
        r.backup_applied = Some(now());
        r.uploads.clear();
        Ok(())
    })
}

pub fn clear_review(root: &Path) {
    if edit(root, |data| {
        data.review = None;
        Ok(())
    })
    .is_err()
    {
        tracing::warn!("Could not invalidate recovery checks");
    }
}

pub fn checked(app: &App, store: &Store, origin: &str, reachable: bool) {
    if edit(&app.data, |data| {
        if let Some(review) = data
            .review
            .as_mut()
            .filter(|r| r.current(app, store) && r.mode == "new" && r.origin == origin)
        {
            review.reachable = Some(reachable);
            review.checked_at = Some(now());
        }
        Ok(())
    })
    .is_err()
    {
        tracing::warn!("Could not record Omni reachability");
    }
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Receipt {
    pub key: String,
    pub token: String,
    pub sequence: String,
}

pub fn receipts(root: &Path) -> anyhow::Result<BTreeMap<String, Receipt>> {
    Ok(load(root)?.receipts)
}

pub fn label_clusters(root: &Path, clusters: &[(String, String)]) -> Result<()> {
    edit(root, |data| {
        for (id, name) in clusters {
            if !name.is_empty() && name.len() <= 128 && !name.chars().any(char::is_control) {
                data.names.entry(id.clone()).or_insert_with(|| name.clone());
            }
        }
        Ok(())
    })
}

pub fn received(root: &Path, cluster: &str, key: String, token: String) {
    if edit(root, |data| {
        let at = now();
        data.received.insert(cluster.into(), at);
        data.receipts.insert(
            cluster.into(),
            Receipt {
                key,
                token,
                sequence: uuid::Uuid::new_v4().to_string(),
            },
        );
        if let Some(review) = &mut data.review {
            review.uploads.insert(cluster.into(), at);
        }
        Ok(())
    })
    .is_err()
    {
        tracing::warn!("Could not record signed snapshot receipt");
    }
}

impl Review {
    fn current(&self, app: &App, store: &Store) -> bool {
        self.issuer == app.issuer()
            && self.callback == hex::encode(Sha256::digest(&store.redirect_uri))
    }
}

// Compare file metadata without re-reading the snapshot body on each poll.
pub fn fingerprint(meta: &std::fs::Metadata) -> anyhow::Result<String> {
    let modified = meta.modified()?.duration_since(std::time::UNIX_EPOCH)?;
    Ok(format!("{}:{}", meta.len(), modified.as_nanos()))
}

pub async fn get(State(app): State<App>, headers: HeaderMap) -> Result<Json<Value>> {
    auth::admin(&app, &headers).await?;
    let root = app.data.clone();
    let io = app.io.clone().read_owned().await;
    let (mut data, snapshots, objects) =
        tokio::task::spawn_blocking(move || -> anyhow::Result<_> {
            let _io = io;
            let files = retention::inventory(&root.join("receiver"))?;
            let mut objects = Vec::new();
            for (id, entries) in &files {
                for (time, name) in entries {
                    let key = format!("{id}/{name}");
                    let meta = root.join("receiver/omni").join(&key).symlink_metadata()?;
                    if meta.is_file() {
                        objects.push((
                            id.clone(),
                            name.clone(),
                            *time,
                            meta.len(),
                            fingerprint(&meta)?,
                        ));
                    }
                }
            }
            let latest: Times = files
                .into_iter()
                .filter_map(|(cluster, files)| files.first().map(|f| (cluster, f.0)))
                .collect();
            Ok((load(&root)?, latest, objects))
        })
        .await
        .map_err(anyhow::Error::from)??;
    let guard = app.store.read().await;
    let store = guard.as_ref().ok_or_else(denied)?;
    data.outcomes
        .retain(|key, value| value.target == target(&app, store, key));
    data.review = data.review.filter(|r| r.current(&app, store));
    let present = data
        .outcomes
        .get("local")
        .and_then(|o| o.completed.as_ref())
        .is_some_and(|a| {
            retention::recovery_name(&a.name) && app.data.join("backups").join(&a.name).is_file()
        });
    let inventory: Vec<_> = objects
        .into_iter()
        .map(|(id, name, time, bytes, token)| {
            let key = format!("{id}/{name}");
            let copies: Vec<_> = data
                .outcomes
                .iter()
                .filter_map(|(destination, outcome)| {
                    let archive = outcome.completed.as_ref()?;
                    if destination == "local" && !present {
                        return None;
                    }
                    (archive.members.as_ref()?.get(&key) == Some(&token)).then_some(destination)
                })
                .collect();
            json!({"cluster":id,"name":name,"time":time,"bytes":bytes,"copies":copies})
        })
        .collect();
    data.history.retain(|name, summary| {
        retention::recovery_name(name)
            && app
                .data
                .join("backups")
                .join(name)
                .symlink_metadata()
                .is_ok_and(|m| m.is_file() && m.len() == summary.bytes)
    });
    data.receipts.clear();
    for outcome in data.outcomes.values_mut() {
        if let Some(file) = &mut outcome.completed {
            file.members = None;
        }
    }
    Ok(Json(
        json!({"evidence":data,"inventory":inventory,"snapshots":snapshots,"now":now(),"local_present":present}),
    ))
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "snake_case", deny_unknown_fields)]
pub enum Change {
    Threshold { hours: u32 },
    Name { cluster: String, name: String },
    Check { id: String },
    Confirm { id: String, step: Step, done: bool },
    Expect { id: String, cluster: String },
}
#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Step {
    Login,
    Retrieved,
    Rehearsal,
}

pub async fn update(
    State(app): State<App>,
    headers: HeaderMap,
    Json(change): Json<Change>,
) -> Result<Json<Value>> {
    auth::csrf(&app, &headers)?;
    auth::admin(&app, &headers).await?;
    let stale = || bad("Omni configuration changed. Refresh the recovery checks.");
    let probe = if let Change::Check { id } = &change {
        let review = load(&app.data)?
            .review
            .filter(|r| r.id == *id)
            .ok_or_else(stale)?;
        {
            let guard = app.store.read().await;
            if !review.current(&app, guard.as_ref().ok_or_else(denied)?) {
                return Err(stale());
            }
        }
        Some(
            endpoint_checks::omni_reachable(&review.origin, &review.profile)
                .await
                .is_ok(),
        )
    } else {
        None
    };
    let guard = app.store.read().await;
    let store = guard.as_ref().ok_or_else(denied)?;
    edit(&app.data, |data| {
        if let Change::Name { cluster, name } = change {
            let name = name.trim();
            if uuid::Uuid::parse_str(&cluster).is_err()
                || !app.data.join("receiver/omni").join(&cluster).is_dir()
                || name.len() > 128
                || name.chars().any(char::is_control)
            {
                return Err(bad("Choose a known cluster and a name up to 128 bytes"));
            }
            if name.is_empty() {
                data.names.remove(&cluster);
            } else {
                data.names.insert(cluster, name.into());
            }
            return Ok(());
        }
        if let Change::Threshold { hours } = change {
            if !(1..=8760).contains(&hours) {
                return Err(bad("Choose between 1 and 8760 hours"));
            }
            data.max_age_hours = hours;
            return Ok(());
        }
        let review = data
            .review
            .as_mut()
            .filter(|r| r.current(&app, store))
            .ok_or_else(stale)?;
        match change {
            Change::Check { id } if id == review.id => {
                review.reachable = probe;
                review.checked_at = Some(now());
            }
            Change::Confirm { id, step, done } if id == review.id => {
                let field = match step {
                    Step::Login => &mut review.login,
                    Step::Retrieved => &mut review.retrieved,
                    Step::Rehearsal => &mut review.rehearsal,
                };
                *field = done.then(now);
            }
            Change::Expect { id, cluster } if id == review.id => {
                review.expected = Some(
                    uuid::Uuid::parse_str(cluster.trim())
                        .map_err(|_| bad("Enter the expected cluster UUID"))?
                        .to_string(),
                );
            }
            _ => return Err(stale()),
        }
        Ok(())
    })?;
    Ok(Json(json!({"ok":true,"reachable":probe})))
}

// Compare encrypted bytes without staging a second archive or trusting its filename.
pub async fn readback(
    State(app): State<App>,
    headers: HeaderMap,
    mut form: Multipart,
) -> Result<Json<Value>> {
    auth::csrf(&app, &headers)?;
    auth::admin(&app, &headers).await?;
    let invalid = || bad("Select an encrypted file matching a recorded copy.");
    let mut field = form
        .next_field()
        .await
        .map_err(|_| invalid())?
        .ok_or_else(invalid)?;
    let key = field.name().ok_or_else(invalid)?.to_string();
    let expected = load(&app.data)?
        .outcomes
        .remove(&key)
        .and_then(|o| o.completed)
        .ok_or_else(invalid)?;
    let mut hash = Sha256::new();
    let mut bytes = 0u64;
    while let Some(chunk) = field.chunk().await.map_err(|_| invalid())? {
        bytes += chunk.len() as u64;
        if bytes > expected.bytes {
            return Err(invalid());
        }
        hash.update(chunk);
    }
    if bytes != expected.bytes || hex::encode(hash.finalize()) != expected.digest {
        return Err(invalid());
    }
    edit(&app.data, |data| {
        let current = data
            .outcomes
            .get_mut(&key)
            .and_then(|o| o.completed.as_mut())
            .filter(|a| a.name == expected.name)
            .ok_or_else(invalid)?;
        current.read_at = Some(now());
        Ok(())
    })?;
    Ok(Json(json!({"ok":true})))
}
