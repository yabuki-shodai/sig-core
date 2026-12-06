use axum::{
    body::{Body, to_bytes},
    http::{Method, Request, StatusCode, header},
};
use serde_json::{Value, json};
use signer_server::routes::router;
use tower::ServiceExt;

#[tokio::test]
async fn health_is_served_by_the_single_signer_api() -> Result<(), Box<dyn std::error::Error>> {
    let router = router();
    let response = router
        .clone()
        .oneshot(Request::builder().uri("/health").body(Body::empty())?)
        .await?;

    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(response.headers()[header::CONTENT_TYPE], "application/json");
    let body = to_bytes(response.into_body(), 1024).await?;
    let body: Value = serde_json::from_slice(&body)?;
    assert_eq!(body, json!({"status": "ok", "service": "signer-server"}));

    for path in ["/signing/health", "/admin/health"] {
        let response = router
            .clone()
            .oneshot(Request::builder().uri(path).body(Body::empty())?)
            .await?;
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }

    let response = router
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/health")
                .body(Body::empty())?,
        )
        .await?;
    assert_eq!(response.status(), StatusCode::METHOD_NOT_ALLOWED);

    Ok(())
}
