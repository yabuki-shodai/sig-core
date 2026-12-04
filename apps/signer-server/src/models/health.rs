#[derive(Clone, Copy)]
pub(crate) enum SignerService {
    Query,
    Signing,
    Admin,
}

pub(crate) struct HealthReport {
    pub(crate) service: SignerService,
}
