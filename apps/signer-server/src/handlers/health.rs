use axum::{Json, extract::State};

use crate::{
    dto::health::HealthResponse, models::health::SignerService, services::health::HealthService,
};

pub(crate) struct HealthHandler;

impl HealthHandler {
    pub(crate) async fn check(State(service): State<SignerService>) -> Json<HealthResponse> {
        Json(HealthService::liveness(service).into())
    }
}
