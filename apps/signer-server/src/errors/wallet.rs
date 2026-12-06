use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
};
use lambda_http::tracing::warn;

#[derive(Debug)]
pub(crate) enum WalletError {
    WalletIdGenerationFailed,
    WalletTimestampFormattingFailed,
    SeedGenerationFailed,
    KeyDerivationFailed,
    KmsConfigurationInvalid,
    SeedEncryptionFailed,
    DynamoDbConfigurationInvalid,
    WalletAlreadyExists,
    WalletSaveFailed,
}

impl IntoResponse for WalletError {
    fn into_response(self) -> Response {
        match self {
            Self::WalletAlreadyExists => {
                (StatusCode::CONFLICT, "Wallet already exists").into_response()
            }
            Self::WalletIdGenerationFailed
            | Self::WalletTimestampFormattingFailed
            | Self::SeedGenerationFailed
            | Self::KeyDerivationFailed
            | Self::KmsConfigurationInvalid
            | Self::SeedEncryptionFailed
            | Self::DynamoDbConfigurationInvalid
            | Self::WalletSaveFailed => {
                warn!(wallet_error = ?self, "Wallet creation failed");
                (StatusCode::INTERNAL_SERVER_ERROR, "Internal server error").into_response()
            }
        }
    }
}
