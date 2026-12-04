use axum::{Router, routing::get};

use crate::{handlers::health::HealthHandler, models::health::SignerService};

pub fn admin_routes() -> Router {
    Router::new()
        .route("/admin/health", get(HealthHandler::check))
        .with_state(SignerService::Admin)
}
