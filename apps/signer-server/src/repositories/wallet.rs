use std::collections::HashMap;

use aws_config::SdkConfig;
use aws_sdk_dynamodb::{
    Client, error::ProvideErrorMetadata, operation::put_item::PutItemError, primitives::Blob,
    types::AttributeValue,
};
use lambda_http::tracing::warn;

use crate::errors::wallet::WalletError;

const PARTITION_KEY: &str = "pk";
const WALLET_PARTITION_VALUE: &str = "WALLET";

pub(crate) struct WalletRepository {
    client: Client,
    table_name: String,
}

impl WalletRepository {
    pub(crate) fn new(config: &SdkConfig, table_name: String) -> Self {
        Self {
            client: Client::new(config),
            table_name,
        }
    }

    /// 固定キーへの条件付き書き込みで、ウォレットを一件だけ保存する。
    pub(crate) async fn insert(
        &self,
        id: &str,
        extended_public_key: &str,
        encrypted_seed: Vec<u8>,
        created_at: &str,
    ) -> Result<(), WalletError> {
        let item = HashMap::from([
            (
                PARTITION_KEY.to_owned(),
                AttributeValue::S(WALLET_PARTITION_VALUE.into()),
            ),
            ("id".to_owned(), AttributeValue::S(id.into())),
            (
                "extended_public_key".to_owned(),
                AttributeValue::S(extended_public_key.into()),
            ),
            (
                "encrypted_seed".to_owned(),
                AttributeValue::B(Blob::new(encrypted_seed)),
            ),
            (
                "created_at".to_owned(),
                AttributeValue::S(created_at.into()),
            ),
        ]);

        let result = self
            .client
            .put_item()
            .table_name(&self.table_name)
            .set_item(Some(item))
            .condition_expression("attribute_not_exists(#pk)")
            .expression_attribute_names("#pk", PARTITION_KEY)
            .send()
            .await;

        match result {
            Ok(_) => Ok(()),
            Err(error) => match error.as_service_error() {
                Some(PutItemError::ConditionalCheckFailedException(_)) => {
                    Err(WalletError::WalletAlreadyExists)
                }
                _ => {
                    warn!(aws_error_code = ?error.code(), sdk_error = %error, "DynamoDB PutItem failed");
                    Err(WalletError::WalletSaveFailed)
                }
            },
        }
    }
}
