use std::sync::Arc;

use axum::{Json, extract::State};
use tokio::sync::OnceCell;

use crate::{
    dto::wallet::WalletResponse, errors::wallet::WalletError, services::wallet::WalletService,
};

pub(crate) struct WalletHandler;

impl WalletHandler {
    pub(crate) async fn create(
        State(service): State<Arc<OnceCell<WalletService>>>,
    ) -> Result<Json<WalletResponse>, WalletError> {
        let service = service.get_or_try_init(WalletService::from_env).await?;
        Ok(Json(service.create().await?))
    }
}
