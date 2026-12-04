use axum::{Router, routing::get};

use crate::{handlers::health::HealthHandler, models::health::SignerService};

pub fn signing_routes() -> Router {
    Router::new()
        .route("/signing/health", get(HealthHandler::check))
        .with_state(SignerService::Signing)
}
