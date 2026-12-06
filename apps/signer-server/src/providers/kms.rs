use aws_config::SdkConfig;
use aws_sdk_kms::{
    Client, error::ProvideErrorMetadata, primitives::Blob, types::EncryptionAlgorithmSpec,
};
use lambda_http::tracing::warn;

use crate::errors::wallet::WalletError;

pub(crate) struct KmsProvider {
    client: Client,
    key_id: String,
}

impl KmsProvider {
    pub(crate) fn new(config: &SdkConfig, key_id: String) -> Self {
        Self {
            client: Client::new(config),
            key_id,
        }
    }

    /// 対称 KMS キーでシードを暗号化し、暗号文のバイト列を返す。
    pub(crate) async fn encrypt_seed(&self, seed: &[u8]) -> Result<Vec<u8>, WalletError> {
        let output = self
            .client
            .encrypt()
            .key_id(&self.key_id)
            .encryption_algorithm(EncryptionAlgorithmSpec::SymmetricDefault)
            .plaintext(Blob::new(seed))
            .send()
            .await
            .map_err(|error| {
                warn!(aws_error_code = ?error.code(), sdk_error = %error, "KMS Encrypt failed");
                WalletError::SeedEncryptionFailed
            })?;

        output
            .ciphertext_blob
            .map(Blob::into_inner)
            .filter(|ciphertext| !ciphertext.is_empty())
            .ok_or_else(|| {
                warn!("KMS Encrypt returned no ciphertext");
                WalletError::SeedEncryptionFailed
            })
    }
}
