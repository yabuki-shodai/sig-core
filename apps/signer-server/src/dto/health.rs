use serde::Serialize;

use crate::models::health::{HealthReport, SignerService};

#[derive(Serialize)]
pub(crate) struct HealthResponse {
    status: &'static str,
    service: &'static str,
}

impl From<HealthReport> for HealthResponse {
    fn from(report: HealthReport) -> Self {
        let service = match report.service {
            SignerService::Query => "signer-query",
            SignerService::Signing => "signer-signing",
            SignerService::Admin => "signer-admin",
        };

        Self {
            status: "ok",
            service,
        }
    }
}
