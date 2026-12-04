use crate::models::health::{HealthReport, SignerService};

pub(crate) struct HealthService;

impl HealthService {
    pub(crate) fn liveness(service: SignerService) -> HealthReport {
        HealthReport { service }
    }
}
