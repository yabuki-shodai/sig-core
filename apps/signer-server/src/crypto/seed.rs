use zeroize::Zeroizing;

use crate::errors::wallet::WalletError;

const SEED_LENGTH: usize = 32;

/// OS の暗号学的乱数源から 32 バイトのシードを生成する。
pub(crate) fn generate_seed() -> Result<Zeroizing<[u8; SEED_LENGTH]>, WalletError> {
    let mut seed = Zeroizing::new([0; SEED_LENGTH]);
    getrandom::fill(&mut seed[..]).map_err(|_| WalletError::SeedGenerationFailed)?;
    Ok(seed)
}

#[cfg(test)]
mod tests {
    use super::generate_seed;

    #[test]
    fn generates_distinct_32_byte_seeds() -> Result<(), crate::errors::wallet::WalletError> {
        let first = generate_seed()?;
        let second = generate_seed()?;

        assert_eq!(first.len(), 32);
        assert!(first[..] != second[..]);
        Ok(())
    }
}
