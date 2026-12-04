use lambda_http::tracing::{Level, info, subscriber};

mod dto;
mod handlers;
mod models;
pub mod routes;
mod services;

/// Starts the Lambda event loop for the selected router.
pub async fn run(router: axum::Router, service: &'static str) -> Result<(), lambda_http::Error> {
    // The Lambda runtime can include the raw event in trace-level logs.
    subscriber::fmt()
        .with_max_level(Level::INFO)
        .without_time()
        .with_ansi(false)
        .init();
    info!(service, "Signer Lambda initialized");
    lambda_http::run(router).await
}
