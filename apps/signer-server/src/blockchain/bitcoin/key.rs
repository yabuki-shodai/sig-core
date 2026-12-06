use bitcoin::{
    NetworkKind,
    bip32::{Xpriv, Xpub},
    secp256k1::Secp256k1,
};

use crate::errors::wallet::WalletError;

/// シードから Bitcoin の BIP32 マスター拡張公開鍵を導出する。
pub(crate) fn derive_master_xpub(seed: &[u8], network: NetworkKind) -> Result<Xpub, WalletError> {
    if !(16..=64).contains(&seed.len()) {
        return Err(WalletError::KeyDerivationFailed);
    }

    let master_key =
        Xpriv::new_master(network, seed).map_err(|_| WalletError::KeyDerivationFailed)?;
    let secp = Secp256k1::signing_only();
    Ok(Xpub::from_priv(&secp, &master_key))
}

#[cfg(test)]
mod tests {
    use super::{NetworkKind, WalletError, derive_master_xpub};

    #[test]
    fn derives_bip32_test_vector_1_master_xpub() -> Result<(), WalletError> {
        let seed = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
        let xpub = derive_master_xpub(&seed, NetworkKind::Main)?;

        assert_eq!(
            xpub.to_string(),
            "xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8"
        );
        Ok(())
    }

    #[test]
    fn rejects_seed_lengths_outside_bip32_range() {
        assert!(matches!(
            derive_master_xpub(&[0; 15], NetworkKind::Main),
            Err(WalletError::KeyDerivationFailed)
        ));
        assert!(matches!(
            derive_master_xpub(&[0; 65], NetworkKind::Main),
            Err(WalletError::KeyDerivationFailed)
        ));
    }
}
