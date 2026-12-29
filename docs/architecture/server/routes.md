[Service](README.md) / [Architecture](../README.md)

# HTTP route catalog

This table covers literal Axum registrations in the [main router](../../../server/runtime/main/mod.rs) and [S3 router](../../../server/storage/receiver/mod.rs). ANY delegates method handling to s3s. The inline health response is a liveness signal. Static assets and explicit SPA deep links use services outside this table.

Use the owner link for behavior and the handler name for request and response types. A path prefix alone does not determine authorization. Setup checks use a token, session mutations use the request marker and origin checks, OAuth callbacks use protocol-specific state, and bucket operations use S3 authentication.

| Method | Path | Handler | Owner |
| --- | --- | --- | --- |
| `GET` | `/healthz` | `main::inline` | [Process and HTTP routing](runtime/main/README.md) |
| `GET` | `/api/status` | `auth::status` | [Setup, sessions and accounts](identity/auth/README.md) |
| `POST` | `/api/setup` | `auth::setup` | [Setup, sessions and accounts](identity/auth/README.md) |
| `POST` | `/api/setup/check` | `auth::setup_check` | [Setup, sessions and accounts](identity/auth/README.md) |
| `POST` | `/api/setup/recovery-key` | `recovery::download` | [Owner recovery](identity/recovery/README.md) |
| `POST` | `/api/setup/github-keys` | `recovery::github` | [Owner recovery](identity/recovery/README.md) |
| `POST` | `/api/restore` | `backup::restore` | [Archive creation and restore](storage/backup/README.md) |
| `POST` | `/api/login` | `auth::login` | [Setup, sessions and accounts](identity/auth/README.md) |
| `POST` | `/api/logout` | `auth::logout` | [Setup, sessions and accounts](identity/auth/README.md) |
| `GET` | `/api/me` | `auth::me` | [Setup, sessions and accounts](identity/auth/README.md) |
| `POST` | `/api/password` | `auth::password` | [Setup, sessions and accounts](identity/auth/README.md) |
| `POST` | `/api/password/recover` | `recovery::recover_password` | [Owner recovery](identity/recovery/README.md) |
| `POST` | `/api/password/recovery-code` | `recovery::request_password_recovery` | [Owner recovery](identity/recovery/README.md) |
| `GET` | `/api/users` | `auth::users` | [Setup, sessions and accounts](identity/auth/README.md) |
| `POST` | `/api/users` | `auth::add` | [Setup, sessions and accounts](identity/auth/README.md) |
| `DELETE` | `/api/users/{id}` | `auth::remove` | [Setup, sessions and accounts](identity/auth/README.md) |
| `PUT` | `/api/users/{id}` | `auth::update` | [Setup, sessions and accounts](identity/auth/README.md) |
| `GET` | `/api/recovery/evidence` | `evidence::get` | [Recovery evidence](storage/evidence/README.md) |
| `POST` | `/api/recovery/evidence` | `evidence::update` | [Recovery evidence](storage/evidence/README.md) |
| `POST` | `/api/recovery/readback` | `evidence::readback` | [Recovery evidence](storage/evidence/README.md) |
| `GET` | `/api/overview` | `main::overview` | [Process and HTTP routing](runtime/main/README.md) |
| `GET` | `/api/settings` | `settings::get` | [Backup schedule](storage/settings/README.md) |
| `POST` | `/api/settings` | `settings::update` | [Backup schedule](storage/settings/README.md) |
| `POST` | `/api/oidc` | `oidc::configure` | [Omni identity provider](identity/oidc/README.md) |
| `GET` | `/api/companion/access` | `companion_setup::accesses` | [HTTPS access and issuer selection](access/companion_setup/README.md) |
| `POST` | `/api/companion/access` | `companion_setup::save_access` | [HTTPS access and issuer selection](access/companion_setup/README.md) |
| `DELETE` | `/api/companion/access` | `companion_setup::remove_access` | [HTTPS access and issuer selection](access/companion_setup/README.md) |
| `POST` | `/api/companion/access/health` | `companion_setup::health` | [HTTPS access and issuer selection](access/companion_setup/README.md) |
| `POST` | `/api/companion/access/visibility` | `companion_setup::visibility` | [HTTPS access and issuer selection](access/companion_setup/README.md) |
| `POST` | `/api/companion/local` | `companion_setup::prepare` | [HTTPS access and issuer selection](access/companion_setup/README.md) |
| `GET` | `/api/companion/ca` | `companion_setup::ca` | [HTTPS access and issuer selection](access/companion_setup/README.md) |
| `POST` | `/api/companion/check` | `companion_setup::check` | [HTTPS access and issuer selection](access/companion_setup/README.md) |
| `POST` | `/api/companion/activate` | `companion_setup::activate` | [HTTPS access and issuer selection](access/companion_setup/README.md) |
| `GET` | `/api/omni` | `omni::status` | [Omni configuration lifecycle](integration/omni/README.md) |
| `GET` | `/api/omni/connection` | `connections::get` | [Connector control protocol](access/connections/README.md) |
| `POST` | `/api/omni/connection` | `connections::start` | [Connector control protocol](access/connections/README.md) |
| `DELETE` | `/api/omni/connection` | `connections::cancel` | [Connector control protocol](access/connections/README.md) |
| `GET` | `/api/omni/identity` | `endpoint_checks::companion_identity` | [Endpoint verification](integration/endpoint_checks/README.md) |
| `GET` | `/api/omni/bootstrap` | `omni::bootstrap_status` | [Omni configuration lifecycle](integration/omni/README.md) |
| `POST` | `/api/omni/bootstrap` | `omni::generate` | [Omni configuration lifecycle](integration/omni/README.md) |
| `GET` | `/api/omni/bootstrap/config` | `omni::download_bootstrap` | [Omni configuration lifecycle](integration/omni/README.md) |
| `POST` | `/api/omni/bootstrap/check` | `omni::check_bootstrap` | [Omni configuration lifecycle](integration/omni/README.md) |
| `GET` | `/api/omni/host` | `host_bridge::get` | [Host exchange](integration/host_bridge/README.md) |
| `POST` | `/api/omni/host` | `host_bridge::apply` | [Host exchange](integration/host_bridge/README.md) |
| `POST` | `/api/omni/existing/config` | `omni::download_existing` | [Omni configuration lifecycle](integration/omni/README.md) |
| `POST` | `/api/omni/plan` | `omni::preview` | [Omni configuration lifecycle](integration/omni/README.md) |
| `POST` | `/api/omni/discover` | `omni::discover` | [Omni configuration lifecycle](integration/omni/README.md) |
| `POST` | `/api/omni/location` | `connections::location` | [Connector control protocol](access/connections/README.md) |
| `POST` | `/api/omni/certificate` | `connections::inspect_certificate` | [Connector control protocol](access/connections/README.md) |
| `POST` | `/api/omni/connection/finish` | `connections::finish` | [Connector control protocol](access/connections/README.md) |
| `GET` | `/api/omni/clusters` | `omni_clusters::list` | [Omni cluster inventory](integration/omni_clusters/README.md) |
| `POST` | `/api/omni/clusters` | `omni_clusters::save` | [Omni cluster inventory](integration/omni_clusters/README.md) |
| `POST` | `/api/omni/backup` | `omni_backup::apply` | [Omni backup API](integration/omni_backup/README.md) |
| `POST` | `/api/omni/apply` | `omni::apply` | [Omni configuration lifecycle](integration/omni/README.md) |
| `POST` | `/api/omni/check` | `endpoint_checks::run` | [Endpoint verification](integration/endpoint_checks/README.md) |
| `GET` | `/api/omni/ca` | `omni::ca` | [Omni configuration lifecycle](integration/omni/README.md) |
| `GET` | `/api/omni/talos-ca` | `omni::talos_ca` | [Omni configuration lifecycle](integration/omni/README.md) |
| `GET` | `/api/backup-plan` | `coordinator::get` | [Backup plan](storage/coordinator/README.md) |
| `POST` | `/api/backup-plan` | `coordinator::save` | [Backup plan](storage/coordinator/README.md) |
| `POST` | `/api/backup-run` | `coordinator::start` | [Backup run](storage/coordinator/README.md) |
| `GET` | `/api/backups` | `backup::list` | [Archive creation and restore](storage/backup/README.md) |
| `POST` | `/api/backups` | `backup::make` | [Archive creation and restore](storage/backup/README.md) |
| `POST` | `/api/backups/mounted/check` | `backup::check_mounted` | [Archive creation and restore](storage/backup/README.md) |
| `POST` | `/api/backups/network` | `network_backup::configure` | [Network share destination](storage/network_backup/README.md) |
| `GET` | `/api/backups/{name}` | `backup::download` | [Archive creation and restore](storage/backup/README.md) |
| `GET` | `/api/vault` | `vault::list` | [Recovery material vault](storage/vault/README.md) |
| `POST` | `/api/vault` | `vault::upload` | [Recovery material vault](storage/vault/README.md) |
| `GET` | `/api/vault/{name}` | `vault::download` | [Recovery material vault](storage/vault/README.md) |
| `DELETE` | `/api/vault/{name}` | `vault::remove` | [Recovery material vault](storage/vault/README.md) |
| `POST` | `/api/drive` | `drive::configure` | [Google Drive destination](storage/drive/README.md) |
| `POST` | `/api/drive/connect` | `drive::connect` | [Google Drive destination](storage/drive/README.md) |
| `GET` | `/oauth/google/callback` | `drive::callback` | [Google Drive destination](storage/drive/README.md) |
| `GET` | `/.well-known/openid-configuration` | `oidc::discovery` | [Omni identity provider](identity/oidc/README.md) |
| `GET` | `/oauth/jwks` | `oidc::jwks` | [Omni identity provider](identity/oidc/README.md) |
| `GET` | `/oauth/authorize` | `oidc::authorize` | [Omni identity provider](identity/oidc/README.md) |
| `POST` | `/oauth/token` | `oidc::token` | [Omni identity provider](identity/oidc/README.md) |
| `GET` | `/oauth/userinfo` | `oidc::userinfo` | [Omni identity provider](identity/oidc/README.md) |
| `ANY` | `/omni` | `receiver::receive` | [S3 receiver](storage/receiver/README.md) |
| `ANY` | `/omni/{*key}` | `receiver::receive` | [S3 receiver](storage/receiver/README.md) |
| `GET` | `/.well-known/talos-companion` | `receiver::identity` | [S3 receiver](storage/receiver/README.md) |
