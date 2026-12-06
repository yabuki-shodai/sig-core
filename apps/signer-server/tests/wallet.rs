use axum::{
    body::Body,
    http::{Request, StatusCode, header},
};
use signer_server::routes::router;
use tower::ServiceExt;

#[tokio::test]
async fn wallet_route_allows_only_post() -> Result<(), Box<dyn std::error::Error>> {
    let response = router()
        .oneshot(Request::builder().uri("/wallet").body(Body::empty())?)
        .await?;

    assert_eq!(response.status(), StatusCode::METHOD_NOT_ALLOWED);
    assert_eq!(response.headers()[header::ALLOW], "POST");

    Ok(())
}
