import { HDKey } from '@scure/bip32';
import { testnetVersions } from 'bitcoin';
import type { KeyInfo, SigningResponse } from 'types';
import { derivePublicKeys } from '../blockchain/bitcoin/keys.ts';
import { decryptSeed } from '../clients/kms-client.ts';
import { isSigningResponse } from '../dto/signing.ts';
import { WalletError } from '../errors/wallet-error.ts';
import { getSigningWallet } from '../repositories/wallet-repository.ts';
import { walletSetting } from './wallet-setting.ts';

export async function withSigningKey(
  expected: KeyInfo,
  sign: (root: HDKey) => SigningResponse,
): Promise<SigningResponse> {
  let seed: Uint8Array | undefined;
  let root: HDKey | undefined;
  try {
    const { info, encryptedSeed, extendedPublicKey } = await getSigningWallet(
      walletSetting('WALLET_TABLE_NAME'),
    );
    if (
      info.network !== process.env.BITCOIN_NETWORK ||
      info.id !== expected.id ||
      info.network !== expected.network ||
      info.master_fingerprint !== expected.master_fingerprint ||
      info.derivation_path !== expected.derivation_path ||
      info.account_extended_public_key !== expected.account_extended_public_key
    )
      throw new Error('Signer mismatch');

    seed = await decryptSeed(walletSetting('WALLET_KMS_KEY_ID'), encryptedSeed);
    if (seed?.length !== 32) throw new Error('Invalid seed');
    root = HDKey.fromMasterSeed(
      seed,
      info.network === 'testnet' ? testnetVersions : undefined,
    );
    const derived = derivePublicKeys(root, info.network);
    if (
      derived.extendedPublicKey !== extendedPublicKey ||
      derived.keyInfo.master_fingerprint !== info.master_fingerprint ||
      derived.keyInfo.derivation_path !== info.derivation_path ||
      derived.keyInfo.account_extended_public_key !==
        info.account_extended_public_key
    )
      throw new Error('Stored key mismatch');

    const response = sign(root);
    if (!isSigningResponse(response) || response.signer_id !== info.id)
      throw new Error('Invalid signing response');
    return response;
  } catch {
    throw new WalletError(500, 'Signing failed');
  } finally {
    seed?.fill(0);
    root?.wipePrivateData();
  }
}
