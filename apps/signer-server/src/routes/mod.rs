use std::sync::Arc;

use axum::{
    Router,
    routing::{get, post},
};
use tokio::sync::OnceCell;

use crate::handlers::{health::HealthHandler, wallet::WalletHandler};

pub fn router() -> Router {
    Router::new()
        .route("/health", get(HealthHandler::check))
        .route("/wallet", post(WalletHandler::create))
        .with_state(Arc::new(OnceCell::new()))
}
