use axum::Json;

use crate::dto::health::HealthResponse;

pub(crate) struct HealthHandler;

impl HealthHandler {
    pub(crate) async fn check() -> Json<HealthResponse> {
        Json(HealthResponse {
            status: "ok",
            service: "signer-server",
        })
    }
}
