#![forbid(unsafe_code)]

mod access {
    pub(crate) mod cloudflare_dns;
    pub(crate) mod companion_setup;
    pub(crate) mod connection_agent;
    pub(crate) mod connections;
    pub(crate) mod tailscale;
}

mod identity {
    pub(crate) mod auth;
    pub(crate) mod oidc;
    pub(crate) mod recovery;
}

mod integration {
    pub(crate) mod cluster_backup;
    pub(crate) mod endpoint_checks;
    pub(crate) mod host_agent;
    pub(crate) mod host_bridge;
    pub(crate) mod host_capture;
    pub(crate) mod host_transaction;
    pub(crate) mod omni;
    pub(crate) mod omni_account;
    pub(crate) mod omni_backup;
    pub(crate) mod omni_clusters;
}

mod runtime {
    pub(crate) mod main;
    pub(crate) mod model;
}

mod storage {
    pub(crate) mod backup;
    pub(crate) mod backup_format;
    pub(crate) mod coordinator;
    pub(crate) mod drive;
    pub(crate) mod evidence;
    pub(crate) mod network_backup;
    pub(crate) mod receiver;
    pub(crate) mod retention;
    pub(crate) mod settings;
    pub(crate) mod vault;
}

fn main() -> anyhow::Result<()> {
    if std::env::args().nth(1).as_deref() == Some("omni-host") {
        return integration::host_agent::run();
    }
    runtime::main::run()
}
