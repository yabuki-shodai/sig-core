use axum::{Router, routing::get};

use crate::{handlers::health::HealthHandler, models::health::SignerService};

pub fn query_routes() -> Router {
    Router::new()
        .route("/health", get(HealthHandler::check))
        .with_state(SignerService::Query)
}
