use crate::runtime::model::App;
use axum::{
    Extension, Json, Router,
    extract::{DefaultBodyLimit, Request, State},
    http::{HeaderMap, HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
    routing::{any, get},
};
use s3s::{
    auth::SimpleAuth,
    service::{S3Service, S3ServiceBuilder},
};
use std::sync::Arc;
use tokio::sync::OnceCell;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/omni", any(receive))
        .route("/omni/{*key}", any(receive))
        .route("/.well-known/talos-companion", get(identity))
        .layer(DefaultBodyLimit::disable())
        .layer(Extension(Arc::new(OnceCell::<S3Service>::new())))
}

async fn identity(State(app): State<App>, request: Request) -> Response {
    let store = app.store.read().await;
    let Some(store) = store.as_ref() else {
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    };
    let challenge = url::form_urlencoded::parse(request.uri().query().unwrap_or("").as_bytes())
        .find(|(key, _)| key == "challenge")
        .map(|(_, value)| value.into_owned())
        .unwrap_or_default();
    match crate::integration::endpoint_checks::identity(&store.s3_secret_key, "s3", &challenge) {
        Some(value) => Json(value).into_response(),
        None => StatusCode::BAD_REQUEST.into_response(),
    }
}

// Omni's AWS Go SDK signs "identity". Cloudflare replaces it with "br, gzip"
// before sending the request to the origin. These headers grant no trust:
// s3s must still verify the complete SigV4 signature with the stored secret.
fn restore_signed_encoding(headers: &mut HeaderMap) {
    if !headers.contains_key("cf-ray")
        || !matches!(
            headers
                .get(header::ACCEPT_ENCODING)
                .and_then(|v| v.to_str().ok()),
            Some("br, gzip" | "gzip, br" | "br,gzip" | "gzip,br")
        )
    {
        return;
    }
    let signed = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.strip_prefix("AWS4-HMAC-SHA256 "))
        .and_then(|s| {
            s.split(',')
                .find_map(|part| part.trim().strip_prefix("SignedHeaders="))
        });
    if signed.is_some_and(|names| names.split(';').any(|name| name == "accept-encoding")) {
        headers.insert(
            header::ACCEPT_ENCODING,
            HeaderValue::from_static("identity"),
        );
    }
}

async fn receive(
    State(app): State<App>,
    Extension(receiver): Extension<Arc<OnceCell<S3Service>>>,
    mut request: Request,
) -> Result<Response, StatusCode> {
    let (access_key, secret_key) = {
        let store = app.store.read().await;
        let store = store.as_ref().ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
        (store.s3_access_key.clone(), store.s3_secret_key.clone())
    };
    let _guard = app.io.read().await;
    let service = receiver
        .get_or_try_init(|| async {
            let root = app.data.join("receiver");
            std::fs::create_dir_all(root.join("omni"))?;
            let filesystem = s3s_fs::FileSystem::new(root).map_err(|error| {
                anyhow::anyhow!("S3 filesystem initialization failed: {error:?}")
            })?;
            let mut builder = S3ServiceBuilder::new(filesystem);
            builder.set_auth(SimpleAuth::from_single(access_key, secret_key));
            Ok::<_, anyhow::Error>(builder.build())
        })
        .await
        .map_err(|error| {
            tracing::error!(%error, "S3 receiver initialization failed");
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    // A part, a bucket probe or a rejected signature is not a completed upload.
    let query = request.uri().query().unwrap_or_default();
    let completed = match request.method().as_str() {
        "PUT" => {
            !request.headers().contains_key("x-amz-copy-source")
                && url::form_urlencoded::parse(query.as_bytes())
                    .all(|(key, _)| key == "x-id" || key.starts_with("X-Amz-"))
        }
        "POST" => query.split('&').any(|q| q.starts_with("uploadId=")),
        _ => false,
    };
    let snapshot = request
        .uri()
        .path()
        .strip_prefix("/omni/")
        .and_then(|path| path.split_once('/'))
        .filter(|(_, name)| completed && crate::storage::retention::snapshot_time(name).is_some())
        .and_then(|(id, name)| {
            uuid::Uuid::parse_str(id)
                .ok()
                .map(|uuid| (id.to_owned(), name.to_owned(), uuid))
        });
    restore_signed_encoding(request.headers_mut());
    let response = service
        .call(request.map(s3s::Body::http_body_unsync))
        .await
        .map(|response| response.map(axum::body::Body::new))
        .map_err(|error| {
            tracing::error!(%error, "S3 request failed");
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    if let Some((folder, name, id)) = snapshot
        && response.status().is_success()
    {
        let root = app.data.clone();
        let _ = tokio::task::spawn_blocking(move || {
            let key = format!("{folder}/{name}");
            if let Ok(meta) = root.join("receiver/omni").join(&key).symlink_metadata()
                && meta.is_file()
                && meta.len() > 0
                && let Ok(token) = crate::storage::evidence::fingerprint(&meta)
            {
                crate::storage::evidence::received(&root, &id.to_string(), key, token);
            }
        })
        .await;
    }
    Ok(response)
}
