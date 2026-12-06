use std::env;

use aws_config::BehaviorVersion;
use bitcoin::NetworkKind;
use lambda_http::tracing::warn;
use time::{OffsetDateTime, format_description::well_known::Rfc3339};
use uuid::Builder;

use crate::{
    blockchain::bitcoin::key::derive_master_xpub, crypto::seed::generate_seed,
    dto::wallet::WalletResponse, errors::wallet::WalletError, providers::kms::KmsProvider,
    repositories::wallet::WalletRepository,
};

pub(crate) struct WalletService {
    kms: KmsProvider,
    repository: WalletRepository,
    bitcoin_network: NetworkKind,
}

impl WalletService {
    pub(crate) async fn from_env() -> Result<Self, WalletError> {
        let key_id = env::var("WALLET_KMS_KEY_ID").map_err(|_| {
            warn!("WALLET_KMS_KEY_ID is missing or is not valid UTF-8");
            WalletError::KmsConfigurationInvalid
        })?;
        let table_name =
            env::var("WALLET_TABLE_NAME").map_err(|_| WalletError::DynamoDbConfigurationInvalid)?;

        if key_id.trim().is_empty() {
            warn!("WALLET_KMS_KEY_ID is empty");
            return Err(WalletError::KmsConfigurationInvalid);
        }
        if table_name.trim().is_empty() {
            return Err(WalletError::DynamoDbConfigurationInvalid);
        }

        let config = aws_config::load_defaults(BehaviorVersion::latest()).await;
        if config.region().is_none() {
            warn!("AWS region could not be resolved for KMS");
            return Err(WalletError::KmsConfigurationInvalid);
        }

        let kms = KmsProvider::new(&config, key_id);
        let repository = WalletRepository::new(&config, table_name);
        Ok(Self::new(kms, repository, NetworkKind::Main))
    }

    pub(crate) fn new(
        kms: KmsProvider,
        repository: WalletRepository,
        bitcoin_network: NetworkKind,
    ) -> Self {
        Self {
            kms,
            repository,
            bitcoin_network,
        }
    }

    pub(crate) async fn create(&self) -> Result<WalletResponse, WalletError> {
        let mut id_bytes = [0; 16];
        getrandom::fill(&mut id_bytes).map_err(|_| WalletError::WalletIdGenerationFailed)?;
        let id = Builder::from_random_bytes(id_bytes).into_uuid().to_string();
        let created_at = OffsetDateTime::now_utc()
            .format(&Rfc3339)
            .map_err(|_| WalletError::WalletTimestampFormattingFailed)?;

        let (extended_public_key, encrypted_seed) = {
            let seed = generate_seed()?;
            let extended_public_key =
                derive_master_xpub(&seed[..], self.bitcoin_network)?.to_string();
            let encrypted_seed = self.kms.encrypt_seed(&seed[..]).await?;
            (extended_public_key, encrypted_seed)
        };

        self.repository
            .insert(&id, &extended_public_key, encrypted_seed, &created_at)
            .await?;

        Ok(WalletResponse {
            id,
            extended_public_key,
            created_at,
        })
    }
}
