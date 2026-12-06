use axum::{Router, routing::get};

use crate::handlers::health::HealthHandler;

pub fn router() -> Router {
    Router::new().route("/health", get(HealthHandler::check))
}
