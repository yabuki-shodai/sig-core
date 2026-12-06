use serde::Serialize;

#[derive(Serialize)]
pub(crate) struct WalletResponse {
    pub(crate) id: String,
    pub(crate) extended_public_key: String,
    pub(crate) created_at: String,
}
