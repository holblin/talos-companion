//! Administrator-only exchange with the optional, independently started host process.
use super::{endpoint_checks, omni};
use crate::{identity::auth, runtime::model::*, storage::evidence};
use axum::{Json, extract::State, http::HeaderMap};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    io::Write,
    path::{Path, PathBuf},
    time::Duration,
};
use tokio::time::{Instant, sleep};

const DIR: &str = "/omni-capture";
pub const FILE: &str = "apply.json";
pub const READY: &str = "apply-ready";
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Job {
    pub id: uuid::Uuid,
    pub expected: String,
    pub yaml: String,
    pub target: String,
    pub issuer: String,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Approval {
    confirmed: bool,
    request: omni::Request,
}

fn available(dir: &Path) -> bool {
    dir.join(READY).symlink_metadata().is_ok_and(|m| {
        m.is_file()
            && m.modified()
                .ok()
                .and_then(|t| t.elapsed().ok())
                .is_some_and(|age| age < Duration::from_secs(15))
    })
}
fn status(app: &App, phase: &str, running: bool, success: bool, error: Option<&str>) {
    *app.host_progress.lock().unwrap() =
        json!({"phase":phase,"running":running,"success":success,"error":error,"at":now()});
}
pub async fn get(State(app): State<App>, headers: HeaderMap) -> Result<Json<Value>> {
    auth::admin(&app, &headers).await?;
    Ok(Json(
        json!({"available":available(Path::new(DIR)),"status":app.host_progress.lock().unwrap().clone()}),
    ))
}

pub async fn apply(
    State(app): State<App>,
    headers: HeaderMap,
    Json(input): Json<Approval>,
) -> Result<Json<Value>> {
    auth::csrf(&app, &headers)?;
    auth::admin(&app, &headers).await?;
    let req = input.request;
    if !input.confirmed
        || req.migrate_address
        || req.primary_config.trim().is_empty()
        || !available(Path::new(DIR))
    {
        return Err(bad(
            "Confirm a reviewed existing file with an active host helper. Address changes require manual review.",
        ));
    }
    let guard = app
        .backup_lock
        .clone()
        .try_lock_owned()
        .map_err(|_| bad("Another operation is running."))?;
    let issuer = omni::origin(&app.issuer())?;
    let target = omni::origin(&req.integration.omni_url)?;
    if issuer != omni::origin(&req.integration.companion_url)?
        || omni::origin(&crate::access::connections::settings().omni_origin)? != target
    {
        return Err(bad(
            "Use the active Companion issuer and verified Omni origin.",
        ));
    }
    let checks = endpoint_checks::run(
        State(app.clone()),
        headers.clone(),
        Json(req.integration.clone()),
    )
    .await?
    .0;
    if !checks["checks"]
        .as_array()
        .is_some_and(|a| a.len() == 3 && a.iter().all(|c| c["ok"] == true))
    {
        return Err(bad(
            "Verify Companion, Omni and the S3 receiver before applying.",
        ));
    }
    auth::admin(&app, &headers).await?;
    let (yaml, callback) = {
        let state = app.store.read().await;
        omni::reviewed(state.as_ref().ok_or_else(denied)?, &req)?
    };
    let job = Job {
        id: uuid::Uuid::new_v4(),
        expected: hex::encode(Sha256::digest(req.primary_config.as_bytes())),
        yaml,
        target,
        issuer,
    };
    let exchange = Exchange::submit(Path::new(DIR), &job)?;
    status(
        &app,
        "Waiting for the host to verify and restart Omni",
        true,
        false,
        None,
    );
    tokio::spawn(async move {
        let _guard = guard;
        match exchange.wait(&app, &req, &callback).await {
            Ok(()) => status(
                &app,
                "Omni restarted and HTTPS responded. Verify sign-in and a fresh backup.",
                false,
                true,
                None,
            ),
            Err(e) => status(&app, "Omni apply incomplete", false, false, Some(&e.1)),
        }
    });
    Ok(Json(json!({"started":true})))
}
struct Exchange {
    dir: PathBuf,
    id: uuid::Uuid,
}
impl Exchange {
    fn submit(dir: &Path, job: &Job) -> Result<Self> {
        if !available(dir) {
            return Err(bad("Host helper unavailable."));
        }
        let mut file = tempfile::NamedTempFile::new_in(dir).map_err(anyhow::Error::from)?;
        serde_json::to_writer(&mut file, &job).map_err(anyhow::Error::from)?;
        file.as_file().sync_all().map_err(anyhow::Error::from)?;
        file.persist_noclobber(dir.join(FILE))
            .map_err(|_| bad("A host operation is pending. Inspect the host before retrying."))?;
        Ok(Self {
            dir: dir.to_owned(),
            id: job.id,
        })
    }
    fn path(&self, suffix: &str) -> PathBuf {
        self.dir.join(format!("{}.{suffix}", self.id))
    }
    async fn wait(&self, app: &App, req: &omni::Request, callback: &str) -> Result<()> {
        let deadline = Instant::now() + Duration::from_secs(360);
        let mut ack = false;
        let mut previous = None;
        loop {
            if self.path("failed").is_file() {
                if let Some(old) = previous.take() {
                    let mut state = app.store.write().await;
                    let mut current = state.clone().ok_or_else(denied)?;
                    if current.redirect_uri == callback {
                        current.redirect_uri = old;
                        app.persist(&current)?;
                        *state = Some(current);
                    }
                }
                return Err(bad(
                    "The host rejected the change or attempted rollback. Check the host log and Omni before retrying.",
                ));
            }
            if self.path("done").is_file() && ack {
                let state = app.store.read().await;
                evidence::configured(
                    app,
                    state.as_ref().ok_or_else(denied)?,
                    "existing",
                    req.integration.profile.clone(),
                );
                return Ok(());
            }
            if Instant::now() >= deadline {
                return Err(bad(
                    "Host confirmation timed out. Check Omni, its callback and the private rollback file before retrying.",
                ));
            }
            if !ack && self.path("restarted").is_file() {
                status(app, "Verifying the Omni HTTPS endpoint", true, false, None);
                let url = &req.integration.omni_url;
                let profile = if url::Url::parse(url)
                    .ok()
                    .and_then(|u| u.host_str().map(|s| s.ends_with(".ts.net")))
                    == Some(true)
                {
                    omni::Profile::Tailscale
                } else {
                    omni::Profile::Lan
                };
                if endpoint_checks::omni_reachable(url, &profile).await.is_ok() {
                    let mut state = app.store.write().await;
                    let mut next = state.clone().ok_or_else(denied)?;
                    omni::reviewed(&next, req)?;
                    if self.path("failed").exists() {
                        return Err(bad("Host verification expired. Check the rollback."));
                    }
                    let mut ok =
                        tempfile::NamedTempFile::new_in(&self.dir).map_err(anyhow::Error::from)?;
                    ok.write_all(b"ok").map_err(anyhow::Error::from)?;
                    previous = Some(std::mem::replace(
                        &mut next.redirect_uri,
                        callback.to_owned(),
                    ));
                    app.persist(&next)?;
                    if ok.persist_noclobber(self.path("healthy")).is_err() {
                        app.persist(state.as_ref().ok_or_else(denied)?)?;
                        return Err(bad(
                            "Could not confirm health to the host. Inspect rollback.",
                        ));
                    }
                    *state = Some(next);
                    ack = true;
                }
            }
            sleep(Duration::from_secs(2)).await;
        }
    }
}
impl Drop for Exchange {
    fn drop(&mut self) {
        let file = self.dir.join(FILE);
        if std::fs::read(&file)
            .ok()
            .and_then(|v| serde_json::from_slice::<Job>(&v).ok())
            .is_some_and(|j| j.id == self.id)
        {
            let _ = std::fs::remove_file(file);
        }
        for suffix in ["restarted", "healthy", "failed", "done"] {
            let _ = std::fs::remove_file(self.path(suffix));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pending_job_is_exclusive_and_cleaned() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path();
        let job = Job {
            id: uuid::Uuid::new_v4(),
            expected: String::new(),
            issuer: String::new(),
            target: String::new(),
            yaml: "private".into(),
        };
        assert!(Exchange::submit(dir, &job).is_err());
        std::fs::write(dir.join(READY), "").unwrap();
        let Ok(active) = Exchange::submit(dir, &job) else {
            panic!("failed to submit")
        };
        assert!(Exchange::submit(dir, &job).is_err());
        std::fs::write(active.path("done"), "").unwrap();
        drop(active);
        assert!(!dir.join(FILE).exists());
        assert_eq!(dir.read_dir().unwrap().count(), 1);
    }
}
