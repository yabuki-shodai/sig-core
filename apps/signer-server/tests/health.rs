use axum::{
    body::{Body, to_bytes},
    http::{Method, Request, StatusCode, header},
};
use serde_json::{Value, json};
use signer_server::routes::{admin::admin_routes, query::query_routes, signing::signing_routes};
use tower::ServiceExt;

#[tokio::test]
async fn health_endpoints_return_json_and_are_isolated() -> Result<(), Box<dyn std::error::Error>> {
    let endpoints = [
        (query_routes(), "/health", "signer-query"),
        (signing_routes(), "/signing/health", "signer-signing"),
        (admin_routes(), "/admin/health", "signer-admin"),
    ];

    for (router, path, service) in &endpoints {
        let response = router
            .clone()
            .oneshot(Request::builder().uri(*path).body(Body::empty())?)
            .await?;

        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(response.headers()[header::CONTENT_TYPE], "application/json");
        let body = to_bytes(response.into_body(), 1024).await?;
        let body: Value = serde_json::from_slice(&body)?;
        assert_eq!(body, json!({"status": "ok", "service": service}));

        for (_, other_path, _) in &endpoints {
            if other_path != path {
                let response = router
                    .clone()
                    .oneshot(Request::builder().uri(*other_path).body(Body::empty())?)
                    .await?;
                assert_eq!(response.status(), StatusCode::NOT_FOUND);
            }
        }

        let response = router
            .clone()
            .oneshot(
                Request::builder()
                    .method(Method::POST)
                    .uri(*path)
                    .body(Body::empty())?,
            )
            .await?;
        assert_eq!(response.status(), StatusCode::METHOD_NOT_ALLOWED);
    }

    Ok(())
}
