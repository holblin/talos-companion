//! One coordinated run, serialized with legacy exports, restore and integration changes.
use crate::{
    access::connections,
    identity::auth,
    integration::{cluster_backup, omni, omni_account},
    runtime::model::*,
    storage::{backup, backup_format, evidence, retention},
};
use axum::{Json, extract::State, http::HeaderMap};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    collections::BTreeMap,
    io::Write,
    path::{Path, PathBuf},
    time::Duration,
};
use tokio::time::{Instant, sleep};

const PLAN: &str = "backup-plan.json";
const LAST: &str = "backup-result.json";
const BRIDGE: &str = "/omni-capture";

#[derive(Default, Deserialize, Serialize)]
struct Plan {
    host: bool,
    target: String,
    issuer: String,
    sealed: Vec<u8>,
    #[serde(default)]
    shared: bool,
}

fn read<T: serde::de::DeserializeOwned + Default>(path: &Path) -> anyhow::Result<T> {
    match std::fs::read(path) {
        Ok(bytes) => Ok(serde_json::from_slice(&bytes)?),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(T::default()),
        Err(e) => Err(e.into()),
    }
}
fn persist(path: &Path, data: &impl Serialize) -> anyhow::Result<()> {
    let mut tmp = tempfile::NamedTempFile::new_in(path.parent().unwrap())?;
    serde_json::to_writer(&mut tmp, data)?;
    tmp.as_file().sync_all()?;
    tmp.persist(path)?;
    Ok(())
}
fn target() -> String {
    omni::origin(&connections::settings().omni_origin).unwrap_or_default()
}
fn bridge() -> bool {
    Path::new(BRIDGE)
        .symlink_metadata()
        .is_ok_and(|m| m.is_dir())
}

pub async fn get(State(app): State<App>, headers: HeaderMap) -> Result<Json<Value>> {
    auth::admin(&app, &headers).await?;
    let plan: Plan = read(&app.data.join(PLAN))?;
    let mut status = app.backup_progress.lock().unwrap().clone();
    if status.is_null() {
        status = read(&app.data.join(LAST))?;
        if status["running"] == true {
            status = json!({"running":false,"phase":"Interrupted","error":"Companion restarted during a backup. Check Omni and the archive history before retrying."});
        }
    }
    let origin = target();
    let available = omni_account::exists(&app) && omni_account::shared(&app).await.is_ok();
    let enabled = plan.shared || !plan.sealed.is_empty();
    Ok(Json(
        json!({"target":origin,"host_available":bridge(),"host":plan.host,"shared":plan.shared,"automation":available,"clusters":enabled,"needs_key":enabled&&((plan.shared&&!available)||plan.target!=origin||plan.issuer!=app.issuer()),"status":status}),
    ))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Change {
    clusters: bool,
    #[serde(default)]
    shared: bool,
    host: bool,
    downtime_approved: bool,
    target: String,
    key: String,
}

pub async fn save(
    State(app): State<App>,
    headers: HeaderMap,
    Json(change): Json<Change>,
) -> Result<Json<Value>> {
    auth::csrf(&app, &headers)?;
    auth::admin(&app, &headers).await?;
    let _guard = app
        .backup_lock
        .try_lock()
        .map_err(|_| bad("Wait for the current operation to finish."))?;
    if change.host && (!bridge() || !change.downtime_approved) {
        return Err(bad(
            "Mount the capture directory and approve a brief Omni outage for each run.",
        ));
    }
    let mut plan = Plan {
        host: change.host,
        ..Plan::default()
    };
    if change.clusters {
        plan.target = target();
        plan.issuer = app.issuer();
        if plan.target.is_empty() || plan.target != change.target {
            return Err(bad(
                "Review the Omni HTTPS address in Omni configuration first.",
            ));
        }
        let key = change.key.trim();
        if change.shared {
            if !key.is_empty() {
                return Err(bad("Select one source for Omni credentials."));
            }
            omni_account::shared(&app).await?;
            plan.shared = true;
        } else if key.is_empty() {
            let old: Plan = read(&app.data.join(PLAN))?;
            if old.target != plan.target || old.issuer != plan.issuer || old.sealed.is_empty() {
                return Err(bad(
                    "Supply a dedicated Omni service account key for this address.",
                ));
            }
            plan.sealed = old.sealed;
        } else {
            if key.len() > 32768 || key.contains(['\0', '\n', '\r']) {
                return Err(bad("Enter only the service account key."));
            }
            let plain = serde_json::to_vec(&(&plan.target, &plan.issuer, key))
                .map_err(anyhow::Error::from)?;
            let pass = app.backup_passphrase.clone();
            plan.sealed = tokio::task::spawn_blocking(move || -> anyhow::Result<_> {
                let mut writer = backup_format::encrypt(Vec::new(), &pass)?;
                writer.write_all(&plain)?;
                Ok(writer.finish()?)
            })
            .await
            .map_err(anyhow::Error::from)??;
        }
    }
    persist(&app.data.join(PLAN), &plan)?;
    Ok(Json(json!({"ok":true})))
}

fn progress(app: &App, value: Value) {
    if persist(&app.data.join(LAST), &value).is_err() {
        tracing::warn!("Could not persist backup progress");
    }
    *app.backup_progress.lock().unwrap() = value;
}
fn phase(app: &App, label: &str) {
    progress(app, json!({"running":true,"phase":label}));
}
pub fn copying(app: &App, name: &str) {
    let active = app.backup_progress.lock().unwrap()["running"] == true;
    if active {
        progress(
            app,
            json!({"running":true,"phase":"Copying encrypted archive","name":name}),
        );
    }
}

pub async fn start(State(app): State<App>, headers: HeaderMap) -> Result<Json<Value>> {
    auth::csrf(&app, &headers)?;
    auth::admin(&app, &headers).await?;
    let guard = app
        .backup_lock
        .clone()
        .try_lock_owned()
        .map_err(|_| bad("Another operation is already running."))?;
    let destination = app.settings.borrow().schedule.destination.clone();
    phase(&app, "Starting backup");
    tokio::spawn(async move {
        let _guard = guard;
        let _ = run(&app, &destination, false).await;
    });
    Ok(Json(json!({"started":true})))
}

pub async fn run(app: &App, destination: &str, scheduled: bool) -> Result<Value> {
    phase(app, "Checking backup plan");
    let result = execute(app, destination, scheduled).await;
    let mut status = match &result {
        Ok(v) => {
            json!({"phase":if v["warning"].is_string(){"Completed with warnings"}else{"Backup complete"},"name":v["name"],"warning":v["warning"]})
        }
        Err(e) => json!({"phase":"Backup failed","error":e.1}),
    };
    status["running"] = json!(false);
    status["at"] = json!(now());
    status["scheduled"] = json!(scheduled);
    status["destination"] = json!(destination);
    progress(app, status);
    result
}

#[derive(Default)]
pub struct Inputs {
    pub capture: Option<Capture>,
    required: BTreeMap<String, String>,
}
impl Inputs {
    pub fn verify(&self, members: &BTreeMap<String, String>) -> anyhow::Result<()> {
        for (key, token) in &self.required {
            anyhow::ensure!(
                members.get(key) == Some(token),
                "Requested snapshot changed or was excluded by retention"
            );
        }
        Ok(())
    }
}
async fn execute(app: &App, destination: &str, scheduled: bool) -> Result<Value> {
    let plan: Plan = read(&app.data.join(PLAN))?;
    let mut inputs = Inputs::default();
    if plan.shared || !plan.sealed.is_empty() {
        let pass = app.backup_passphrase.clone();
        let (url, issuer, key): (String, String, String) = if plan.shared {
            (
                plan.target.clone(),
                plan.issuer.clone(),
                omni_account::shared(app).await?,
            )
        } else {
            tokio::task::spawn_blocking(move || -> anyhow::Result<_> {
                let reader = backup_format::decrypt(std::io::Cursor::new(plan.sealed), &pass)?;
                Ok(serde_json::from_reader(reader)?)
            })
            .await
            .map_err(anyhow::Error::from)?
            .map_err(|_| bad("Re-enter the backup service account key."))?
        };
        if url != target() || issuer != app.issuer() || url != plan.target {
            return Err(bad(
                "Address changed. Reconnect the backup service account.",
            ));
        }
        phase(app, "Requesting fresh snapshots from Omni");
        let before = evidence::receipts(&app.data)?;
        let started = now();
        let clusters = cluster_backup::request(app, &url, &key).await?;
        if clusters.is_empty() {
            return Err(bad(
                "Omni returned no clusters. Check service account access.",
            ));
        }
        evidence::label_clusters(&app.data, &clusters)?;
        let deadline = Instant::now() + Duration::from_secs(300);
        loop {
            let latest = evidence::receipts(&app.data)?;
            let mut missing = Vec::new();
            inputs.required.clear();
            for (id, _) in &clusters {
                if let Some(r) = latest.get(id)
                    && fresh(id, r, before.get(id), started)
                {
                    inputs.required.insert(r.key.clone(), r.token.clone());
                } else {
                    missing.push(id.clone());
                }
            }
            if inputs.required.len() == clusters.len() {
                break;
            }
            {
                let message = format!(
                    "Received {} of {} fresh cluster snapshots",
                    inputs.required.len(),
                    clusters.len()
                );
                if app.backup_progress.lock().unwrap()["phase"] != message {
                    phase(app, &message);
                }
            }
            if Instant::now() >= deadline {
                return Err(bad(&format!(
                    "Missing fresh snapshots for {}. Check Omni and the receiver. No new archive was created.",
                    missing.join(", ")
                )));
            }
            sleep(Duration::from_secs(2)).await;
        }
    }
    if plan.host {
        phase(app, "Capturing Omni database, configuration and keys");
        inputs.capture = Some(capture(Path::new(BRIDGE)).await?);
    }
    phase(app, "Encrypting local recovery archive");
    backup::package(app, destination, scheduled, inputs).await
}

fn fresh(id: &str, r: &evidence::Receipt, old: Option<&evidence::Receipt>, started: u64) -> bool {
    old.is_none_or(|prior| prior.sequence != r.sequence)
        && r.key.split_once('/').is_some_and(|(folder, name)| {
            folder == id && retention::snapshot_time(name).is_some_and(|time| time >= started)
        })
}

pub struct Capture {
    dir: PathBuf,
    pub id: String,
}
impl Capture {
    pub fn path(&self) -> PathBuf {
        self.dir.join(format!("{}.tar", self.id))
    }
    fn failed(&self) -> PathBuf {
        self.dir.join(format!("{}.failed", self.id))
    }
}
impl Drop for Capture {
    fn drop(&mut self) {
        let request = self.dir.join("request");
        if std::fs::read_to_string(&request).is_ok_and(|s| s.trim() == self.id) {
            let _ = std::fs::remove_file(request);
        }
        let _ = std::fs::remove_file(self.path());
        let _ = std::fs::remove_file(self.failed());
    }
}
async fn capture(dir: &Path) -> Result<Capture> {
    if !dir.symlink_metadata().is_ok_and(|m| m.is_dir()) {
        return Err(bad("Mount the private Omni capture directory first."));
    }
    let response = Capture {
        dir: dir.to_owned(),
        id: uuid::Uuid::new_v4().to_string(),
    };
    let mut request = tempfile::NamedTempFile::new_in(dir).map_err(anyhow::Error::from)?;
    writeln!(request, "{}", response.id).map_err(anyhow::Error::from)?;
    request
        .persist_noclobber(dir.join("request"))
        .map_err(|_| {
            bad("An Omni capture request exists. Check the host helper before retrying.")
        })?;
    let deadline = Instant::now() + Duration::from_secs(600);
    loop {
        if response.failed().exists() || Instant::now() >= deadline {
            return Err(bad(
                "No confirmed Omni database capture. Verify Omni is running and inspect the host helper.",
            ));
        }
        if let Ok(meta) = response.path().symlink_metadata() {
            if !meta.is_file() || meta.len() < 1024 {
                return Err(bad("Invalid Omni capture. Inspect the host helper."));
            }
            return Ok(response);
        }
        sleep(Duration::from_secs(1)).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_fresh_matching_receipts_and_retained_objects_qualify() {
        let time = now();
        let r = evidence::Receipt {
            key: format!("id/{:016X}.snapshot", time.wrapping_neg()),
            token: "file".into(),
            sequence: "new".into(),
        };
        assert!(fresh("id", &r, None, time));
        assert!(!fresh("id", &r, Some(&r), time));
        assert!(!fresh("other", &r, None, time));
        assert!(!fresh("id", &r, None, time + 1));
        let mut inputs = Inputs::default();
        inputs.required.insert(r.key.clone(), r.token.clone());
        assert!(inputs.verify(&BTreeMap::new()).is_err());
        assert!(
            inputs
                .verify(&BTreeMap::from([(r.key, "changed".into())]))
                .is_err()
        );
        assert!(inputs.verify(&inputs.required).is_ok());
    }
    #[tokio::test(start_paused = true)]
    async fn exchange_cleanup_and_exclusion() {
        let dir = tempfile::tempdir().unwrap();
        let helper = async {
            tokio::task::yield_now().await;
            let id = std::fs::read_to_string(dir.path().join("request")).unwrap();
            std::fs::write(dir.path().join(format!("{}.tar", id.trim())), [1u8; 2048]).unwrap();
        };
        let (result, _) = tokio::join!(capture(dir.path()), helper);
        let Ok(file) = result else {
            panic!("capture failed")
        };
        assert!(capture(dir.path()).await.is_err());
        assert!(file.path().exists());
        drop(file);
        assert_eq!(dir.path().read_dir().unwrap().count(), 0);
        assert!(capture(dir.path()).await.is_err());
        assert_eq!(dir.path().read_dir().unwrap().count(), 0);
    }
}
