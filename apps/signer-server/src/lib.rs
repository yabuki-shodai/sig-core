use lambda_http::tracing::{Level, info, subscriber};

mod blockchain;
mod crypto;
mod dto;
mod errors;
mod handlers;
mod providers;
mod repositories;
pub mod routes;
mod services;

/// Starts the Lambda event loop for the Signer API.
pub async fn run() -> Result<(), lambda_http::Error> {
    // The Lambda runtime can include the raw event in trace-level logs.
    subscriber::fmt()
        .with_max_level(Level::INFO)
        .without_time()
        .with_ansi(false)
        .init();
    info!("Signer Lambda initialized");

    // router
    lambda_http::run(routes::router()).await
}
