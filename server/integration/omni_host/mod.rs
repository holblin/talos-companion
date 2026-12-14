//! Local RPC for a single owner-pinned Unraid installation.
use super::{
    endpoint_checks,
    omni::{self, Integration},
};
use crate::{identity::auth, runtime::model::*};
use axum::{Json, extract::State, http::HeaderMap};
use serde::{Deserialize, Serialize};
use serde_json::Value;
#[cfg(any(unix, test))]
use serde_json::json;
#[cfg(any(unix, test))]
use sha2::{Digest, Sha256};
use std::path::Path;
#[cfg(any(unix, test))]
use std::time::Duration;
#[cfg(unix)]
use tokio::io::{AsyncReadExt, AsyncWriteExt};

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Desired {
    integration: Integration,
    admin: String,
    callback: String,
    client: String,
    secret: String,
    access: String,
    backup_secret: String,
}
impl Desired {
    fn new(s: &Store, admin: String, mut integration: Integration) -> Result<Self> {
        omni::validate(&integration)?;
        integration.companion_url = omni::origin(&integration.companion_url)?;
        integration.omni_url = omni::origin(&integration.omni_url)?;
        Ok(Self {
            integration,
            admin,
            callback: s.redirect_uri.clone(),
            client: s.client_id.clone(),
            secret: s.client_secret.clone(),
            access: s.s3_access_key.clone(),
            backup_secret: s.s3_secret_key.clone(),
        })
    }
}
#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Approval {
    integration: Integration,
    revision: String,
    confirmed: bool,
    key: String,
}
#[derive(Deserialize, Serialize)]
struct Message {
    desired: Desired,
    approval: Option<Approval>,
}

const UNAVAILABLE: &str =
    "Omni helper unavailable. Check Companion Omni Apply in Unraid User Scripts.";
const UNCERTAIN: &str =
    "Connection interrupted. Check Omni, the callback and backup settings before retrying.";
#[cfg(unix)]
async fn exchange(
    mut stream: impl tokio::io::AsyncRead + tokio::io::AsyncWrite + Unpin,
    msg: &Message,
) -> Result<Value> {
    stream
        .write_all(&serde_json::to_vec(msg).map_err(|_| bad(UNAVAILABLE))?)
        .await
        .map_err(|_| bad(UNCERTAIN))?;
    stream.shutdown().await.map_err(|_| bad(UNCERTAIN))?;
    let mut data = Vec::new();
    stream
        .take(65536)
        .read_to_end(&mut data)
        .await
        .map_err(|_| bad(UNCERTAIN))?;
    let response: Value = serde_json::from_slice(&data).map_err(|_| bad(UNCERTAIN))?;
    if let Some(error) = response["error"].as_str() {
        return Err(bad(error));
    }
    if response["ok"] != true {
        return Err(bad(UNCERTAIN));
    }
    Ok(response)
}
async fn send(data: &Path, msg: &Message) -> Result<Value> {
    #[cfg(unix)]
    {
        let stream = tokio::net::UnixStream::connect(data.join("omni-apply.sock"))
            .await
            .map_err(|_| bad(UNAVAILABLE))?;
        if stream.peer_cred().map_err(|_| bad(UNAVAILABLE))?.uid() != 0 {
            return Err(bad(UNAVAILABLE));
        }
        tokio::time::timeout(Duration::from_secs(105), exchange(stream, msg))
            .await
            .map_err(|_| bad(UNCERTAIN))?
    }
    #[cfg(not(unix))]
    {
        let _ = (data, msg);
        Err(bad(UNAVAILABLE))
    }
}

async fn desired(app: &App, headers: &HeaderMap, i: Integration) -> Result<Desired> {
    auth::csrf(app, headers)?;
    let user = auth::admin(app, headers).await?;
    if omni::origin(&i.companion_url)? != app.issuer() {
        return Err(bad("Select the active Companion HTTPS address first."));
    }
    Desired::new(
        app.store.read().await.as_ref().ok_or_else(denied)?,
        user.email,
        i,
    )
}
pub async fn preview(
    State(app): State<App>,
    headers: HeaderMap,
    Json(i): Json<Integration>,
) -> Result<Json<Value>> {
    let desired = desired(&app, &headers, i).await?;
    Ok(Json(
        send(
            &app.data,
            &Message {
                desired,
                approval: None,
            },
        )
        .await?,
    ))
}
pub async fn apply(
    State(app): State<App>,
    headers: HeaderMap,
    Json(a): Json<Approval>,
) -> Result<Json<Value>> {
    let _ = desired(&app, &headers, a.integration.clone()).await?;
    validate_approval(&a)?;
    let checks = endpoint_checks::run(
        State(app.clone()),
        headers.clone(),
        Json(a.integration.clone()),
    )
    .await?
    .0;
    if !checks["checks"]
        .as_array()
        .is_some_and(|c| c.len() == 3 && c.iter().all(|v| v["ok"] == true))
    {
        return Err(bad(
            "Network checks failed. Verify all three connections again.",
        ));
    }
    // Finish the callback update even if the browser closes during restart.
    tokio::spawn(async move{
        let _lock=app.backup_lock.lock().await;
        let desired=desired(&app,&headers,a.integration.clone()).await?;
        let msg=Message{desired,approval:Some(a)};
        let reply=send(&app.data,&msg).await?;
        let mut guard=app.store.write().await;
        let mut s=guard.clone().ok_or_else(denied)?;
        let d=msg.desired;
        if app.issuer()!=d.integration.companion_url || s.redirect_uri!=d.callback || s.client_secret!=d.secret || s.client_id!=d.client || s.s3_access_key!=d.access || s.s3_secret_key!=d.backup_secret {
            return Err(bad("Omni changed, but Companion settings changed concurrently. Review the callback and credentials immediately."))
        }
        s.integration=d.integration;
        s.redirect_uri=format!("{}/oidc/consume",s.integration.omni_url);
        app.persist(&s).map_err(|_|bad("Omni changed but the callback could not be saved. Register the reviewed callback under Identity."))?;
        crate::storage::evidence::configured(&app,&s,"existing",s.integration.profile.clone());
        *guard=Some(s);
        Ok(Json(reply))
    }).await.map_err(|_|bad(UNCERTAIN))?
}
fn validate_approval(a: &Approval) -> Result<()> {
    if !a.confirmed
        || a.revision.is_empty()
        || a.key.trim().is_empty()
        || a.key.len() > 32768
        || a.key.contains(['\0', '\n', '\r'])
    {
        return Err(bad(
            "Review and confirm the change and enter a temporary Omni service account key.",
        ));
    }
    Ok(())
}

#[cfg(any(unix, test))]
mod host {
    use super::*;
    use std::{
        fs,
        io::Write,
        process::{Command, Stdio},
    };
    const CONFIG: &str = "/mnt/user/appdata/omni";
    const TARGET: &str = "Expected a running Omni container with /config/omni.yaml and the standard Unraid appdata mount.";
    const CHANGED: &str = "Omni or Companion changed. Review the live configuration again.";
    const SAVE: &str = "Could not save private files. Check free space and permissions on Unraid.";
    fn docker(args: &[&str], key: Option<&str>) -> Option<Vec<u8>> {
        let mut cmd = Command::new("/usr/bin/timeout");
        cmd.args(["-k", "2", "15", "/usr/bin/docker"])
            .args(args)
            .stdin(Stdio::null())
            .stderr(Stdio::null());
        if let Some(key) = key {
            cmd.env("OMNI_ENDPOINT", "https://127.0.0.1:8443")
                .env("OMNI_SERVICE_ACCOUNT_KEY", key)
                .stdout(Stdio::null());
            return cmd.status().ok()?.success().then(Vec::new);
        }
        let out = cmd.output().ok()?;
        out.status.success().then_some(out.stdout)
    }
    fn inspect() -> Result<String> {
        let raw=docker(&["inspect","-f",r#"[{{json .Id}},{{json .State.Running}},{{json .Path}},{{json .Config.Cmd}},{{json .Mounts}},{{json .Config.Image}},{{json .Config.User}}]"#,"Omni"],None).ok_or_else(||bad(TARGET))?;
        let v: Value = serde_json::from_slice(&raw).map_err(|_| bad(TARGET))?;
        if v[1] != true
            || v[2] != "/omni"
            || v[3] != json!(["--config-path=/config/omni.yaml"])
            || !v[4].as_array().is_some_and(|m| {
                m.iter().any(|x| {
                    x["Source"] == CONFIG && x["Destination"] == "/config" && x["RW"] == true
                })
            })
            || !v[5]
                .as_str()
                .is_some_and(|s| s.starts_with("ghcr.io/siderolabs/omni:"))
            || v[6] != ""
        {
            return Err(bad(TARGET));
        }
        Ok(v[0].as_str().ok_or_else(|| bad(TARGET))?.into())
    }
    fn review(bytes: &[u8], d: &Desired, id: &str) -> Result<(Value, Value)> {
        let mut source = omni::parse(std::str::from_utf8(bytes).map_err(|_| bad(TARGET))?)?;
        if !source["auth"]["initialUsers"]
            .as_array()
            .is_some_and(|users| {
                users
                    .iter()
                    .any(|u| u.as_str().is_some_and(|s| s.eq_ignore_ascii_case(&d.admin)))
            })
        {
            return Err(bad(
                "Sign in as a Companion administrator whose email is listed in Omni’s initialUsers.",
            ));
        }
        let previous = source["auth"]["oidc"]["providerURL"]
            .as_str()
            .and_then(|s| omni::origin(s).ok());
        let advertised = omni::origin(
            source["services"]["api"]["advertisedURL"]
                .as_str()
                .ok_or_else(|| bad(TARGET))?,
        )?;
        let mut overlay = omni::auth_overlay(&d.integration.companion_url, &d.client, &d.secret);
        overlay["services"] = json!({"api":{"advertisedURL":d.integration.omni_url}});
        let mut changes = Vec::new();
        omni::differences(&source, &overlay, "", &mut changes);
        omni::merge(&mut source, &overlay);
        source["etcdBackup"]
            .as_object_mut()
            .ok_or_else(|| bad(TARGET))?
            .remove("localPath");
        let revision = hex::encode(
            Sha256::new()
                .chain_update(id)
                .chain_update(bytes)
                .chain_update(serde_json::to_vec(d).map_err(|_| bad(TARGET))?)
                .finalize(),
        );
        Ok((
            source,
            json!({"ok":true,"changes":changes,"provider":previous,"advertised":advertised,"revision":revision}),
        ))
    }

    trait Runtime {
        fn ready(&self) -> bool;
        fn restart(&self) -> bool;
        fn apply(&self, path: &str) -> bool;
    }
    struct Docker<'a> {
        id: &'a str,
        key: &'a str,
    }
    impl Docker<'_> {
        fn cli(&self, args: &[&str]) -> bool {
            let mut cmd = vec![
                "exec",
                "-e",
                "OMNI_ENDPOINT",
                "-e",
                "OMNI_SERVICE_ACCOUNT_KEY",
                self.id,
                "/omnictl/omnictl-linux-amd64",
            ];
            cmd.extend(args);
            docker(&cmd, Some(self.key)).is_some()
        }
    }
    impl Runtime for Docker<'_> {
        fn ready(&self) -> bool {
            self.cli(&["get", "etcdbackupoverallstatus"])
        }
        fn restart(&self) -> bool {
            if docker(&["restart", "--time", "8", self.id], None).is_none() {
                return false;
            }
            let start = std::time::Instant::now();
            while start.elapsed() < Duration::from_secs(30) {
                std::thread::sleep(Duration::from_secs(2));
                if self.ready() {
                    return true;
                }
            }
            false
        }
        fn apply(&self, path: &str) -> bool {
            self.cli(&["apply", "-f", path])
        }
    }
    fn write_private(dir: &Path, bytes: &[u8]) -> Result<tempfile::NamedTempFile> {
        let mut f = tempfile::NamedTempFile::new_in(dir).map_err(|_| bad(SAVE))?;
        f.write_all(bytes)
            .and_then(|_| f.as_file().sync_all())
            .map_err(|_| bad(SAVE))?;
        Ok(f)
    }
    fn execute(dir: &Path, id: &str, msg: &Message, runner: &impl Runtime) -> Result<Value> {
        let path = dir.join("omni.yaml");
        let before = omni::read_optional(&path)?;
        let d = &msg.desired;
        let (next, preview) = review(&before, d, id)?;
        let Some(a) = &msg.approval else {
            return Ok(preview);
        };
        validate_approval(a)?;
        if preview["revision"] != a.revision {
            return Err(bad(CHANGED));
        }
        if !runner.ready() {
            return Err(bad(
                "Omni rejected the key or its local TLS connection failed. No settings changed. Check the temporary Admin key and Omni trust bundle.",
            ));
        }
        let yaml = serde_yaml_ng::to_string(&next).map_err(|_| bad(SAVE))?;
        let resource = omni::s3_resource(&d.integration.companion_url, &d.access, &d.backup_secret);
        let tmp = write_private(dir, &serde_json::to_vec(&resource).map_err(|_| bad(SAVE))?)?;
        let name = tmp
            .path()
            .file_name()
            .and_then(|x| x.to_str())
            .ok_or_else(|| bad(SAVE))?;
        let rollback = format!("omni.before-companion-{}.yaml", uuid::Uuid::new_v4());
        if omni::read_optional(&path)? != before {
            return Err(bad(CHANGED));
        }
        write_private(dir, &before)?
            .persist_noclobber(dir.join(&rollback))
            .map_err(|_| bad(SAVE))?;
        omni::atomic(&path, yaml.as_bytes())?;
        let started = runner.restart();
        if started && runner.apply(&format!("/config/{name}")) {
            return Ok(json!({"ok":true,"rollback":rollback}));
        }
        let restored = omni::read_optional(&path).is_ok_and(|v| v == yaml.as_bytes())
            && omni::atomic(&path, &before).is_ok()
            && runner.restart();
        let stage = if started {
            "S3 update failed. Check the S3 resource separately because the request may have reached Omni."
        } else {
            "Omni did not become ready. S3 was not changed."
        };
        let outcome = if restored {
            "Previous YAML restored and Omni is reachable."
        } else {
            "Recovery unconfirmed. Check Omni and restore the saved YAML if needed."
        };
        Err(bad(&format!(
            "{stage} {outcome} Saved copy in /config/{rollback}"
        )))
    }
    pub(super) fn handle(msg: Message, issuer: &str, omni: &str) -> Result<Value> {
        if msg.desired.integration.companion_url != issuer
            || msg.desired.integration.omni_url != omni
        {
            return Err(bad(
                "Addresses differ from the pair authorized in Unraid User Scripts.",
            ));
        }
        let id = inspect()?;
        let runner = Docker {
            id: &id,
            key: msg.approval.as_ref().map_or("", |a| &a.key),
        };
        execute(Path::new(CONFIG), &id, &msg, &runner)
    }

    #[cfg(unix)]
    pub(super) fn trusted(pid: i32) -> bool {
        let Some(raw) = docker(
            &["inspect", "-f", "{{.State.Pid}}", "talos-companion"],
            None,
        ) else {
            return false;
        };
        let Some(main) = std::str::from_utf8(&raw)
            .ok()
            .and_then(|s| s.trim().parse::<i32>().ok())
        else {
            return false;
        };
        let ns = |p| fs::read_link(format!("/proc/{p}/ns/pid")).ok();
        main > 1 && ns(main).is_some_and(|n| Some(n) == ns(pid))
    }
    #[cfg(test)]
    mod tests {
        use super::*;
        use std::cell::RefCell;
        #[derive(Default)]
        struct Fake {
            calls: RefCell<Vec<String>>,
            fail: bool,
        }
        impl Runtime for Fake {
            fn ready(&self) -> bool {
                self.calls.borrow_mut().push("ready".into());
                true
            }
            fn restart(&self) -> bool {
                self.calls.borrow_mut().push("restart".into());
                true
            }
            fn apply(&self, path: &str) -> bool {
                assert!(path.starts_with("/config/"));
                self.calls.borrow_mut().push("apply".into());
                !self.fail
            }
        }
        #[test]
        fn scoped_switch() {
            let _handler = handle;
            let dir = tempfile::tempdir().unwrap();
            let p = dir.path().join("omni.yaml");
            let original = r#"auth:
  initialUsers: [admin@example.org]
  oidc: {clientSecret: private, providerURL: "https://old.example.org"}
services:
  api: {advertisedURL: "https://old.example.org", certFile: /tls}
etcdBackup: {localPath: /old}
storage: {key: keep}"#;
            fs::write(&p, original).unwrap();
            let i = Integration {
                companion_url: "https://companion.example.org".into(),
                omni_url: "https://omni.example.org".into(),
                ..Default::default()
            };
            let mut msg = Message {
                desired: Desired {
                    admin: "admin@example.org".into(),
                    client: "client".into(),
                    secret: "new-secret".into(),
                    access: "id".into(),
                    backup_secret: "credential".into(),
                    integration: i.clone(),
                    callback: String::new(),
                },
                approval: None,
            };
            let mut fake = Fake::default();
            let run = |m: &Message, f: &Fake| execute(dir.path(), "id", m, f);
            let plan = run(&msg, &fake).unwrap_or_else(|e| panic!("{}", e.1));
            for secret in ["private", "new-secret", "credential"] {
                assert!(!plan.to_string().contains(secret))
            }
            msg.approval = Some(Approval {
                integration: i,
                revision: plan["revision"].as_str().unwrap().into(),
                confirmed: false,
                key: "temporary".into(),
            });
            assert!(run(&msg, &fake).is_err());
            msg.approval.as_mut().unwrap().confirmed = true;
            msg.desired.admin = "other@example.org".into();
            assert!(run(&msg, &fake).is_err());
            msg.desired.admin = "admin@example.org".into();
            fs::write(&p, format!("{original}\n")).unwrap();
            assert!(run(&msg, &fake).is_err());
            assert!(fake.calls.borrow().is_empty());
            fs::write(&p, original).unwrap();
            fake.fail = true;
            assert!(run(&msg, &fake).is_err());
            assert_eq!(fs::read_to_string(&p).unwrap(), original);
            assert_eq!(
                *fake.calls.borrow(),
                ["ready", "restart", "apply", "restart"]
            );
            fake.fail = false;
            let result = run(&msg, &fake).unwrap_or_else(|e| panic!("{}", e.1));
            assert_eq!(
                fs::read_to_string(dir.path().join(result["rollback"].as_str().unwrap())).unwrap(),
                original
            );
            let next =
                omni::parse(&fs::read_to_string(&p).unwrap()).unwrap_or_else(|e| panic!("{}", e.1));
            assert_eq!(next["storage"]["key"], "keep");
            assert_eq!(next["services"]["api"]["certFile"], "/tls");
            assert_eq!(next["auth"]["oidc"]["clientSecret"], "new-secret");
            assert!(next["etcdBackup"].get("localPath").is_none());
            assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 3);
        }
    }
}

#[cfg(unix)]
pub async fn serve() -> anyhow::Result<()> {
    use std::{
        fs,
        os::unix::fs::{FileTypeExt, PermissionsExt},
    };
    let mut args = std::env::args().skip(2);
    let issuer = args
        .next()
        .ok_or_else(|| anyhow::anyhow!("Missing Companion HTTPS origin"))?;
    let target = args
        .next()
        .ok_or_else(|| anyhow::anyhow!("Missing Omni HTTPS origin"))?;
    for url in [&issuer, &target] {
        anyhow::ensure!(
            omni::origin(url).is_ok_and(|s| &s == url),
            "Expected exact HTTPS origins"
        )
    }
    let socket = Path::new("/mnt/user/appdata/talos-companion/omni-apply.sock");
    if let Ok(meta) = socket.symlink_metadata() {
        anyhow::ensure!(meta.file_type().is_socket(), "Unexpected socket path");
        fs::remove_file(socket)?;
    }
    let listener = tokio::net::UnixListener::bind(socket)?;
    std::os::unix::fs::lchown(socket, Some(99), Some(100))?;
    // The launcher uses umask 077. Refuse a shared or substituted file.
    let meta = socket.symlink_metadata()?;
    anyhow::ensure!(
        meta.file_type().is_socket() && meta.permissions().mode() & 0o077 == 0,
        "Insecure socket permissions"
    );
    loop {
        let (mut stream, _) = listener.accept().await?;
        let Ok(peer) = stream.peer_cred() else {
            continue;
        };
        if peer.uid() != 99 || !peer.pid().is_some_and(host::trusted) {
            continue;
        }
        let mut raw = vec![];
        if !matches!(
            tokio::time::timeout(
                Duration::from_secs(4),
                (&mut stream).take(65537).read_to_end(&mut raw)
            )
            .await,
            Ok(Ok(1..=65536))
        ) {
            continue;
        }
        let Ok(msg) = serde_json::from_slice::<Message>(&raw) else {
            continue;
        };
        let reply = host::handle(msg, &issuer, &target).unwrap_or_else(|e| json!({"error":e.1}));
        let _ = tokio::time::timeout(
            Duration::from_secs(3),
            stream.write_all(reply.to_string().as_bytes()),
        )
        .await;
    }
}
#[cfg(not(unix))]
pub async fn serve() -> anyhow::Result<()> {
    anyhow::bail!("Unraid host required")
}

pub async fn check() -> anyhow::Result<()> {
    let dir = std::path::PathBuf::from(std::env::var("DATA_DIR")?);
    let store: Store = serde_json::from_slice(&std::fs::read(dir.join("state.json"))?)
        .map_err(|_| anyhow::anyhow!("Cannot load Companion"))?;
    let mut args = std::env::args().skip(2);
    let i = Integration {
        companion_url: args.next().unwrap_or_default(),
        omni_url: args.next().unwrap_or_default(),
        ..Default::default()
    };
    let mut last = String::new();
    for u in store.users.iter().filter(|u| u.admin) {
        let desired = Desired::new(&store, u.email.clone(), i.clone())
            .map_err(|_| anyhow::anyhow!("Expected HTTPS origins"))?;
        match send(
            &dir,
            &Message {
                desired,
                approval: None,
            },
        )
        .await
        {
            Ok(reply) => {
                println!(
                    "Read-only review passed. Changed paths: {}",
                    reply["changes"]
                );
                return Ok(());
            }
            Err(e) => last = e.1,
        }
    }
    anyhow::bail!("Review blocked: {last}")
}
