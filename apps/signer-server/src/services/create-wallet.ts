import { randomUUID } from 'node:crypto';
import { encryptSeed } from '../clients/kms-client.ts';
import { WalletKeys } from '../crypto/wallet-keys.ts';
import type { WalletResponse } from '../dto/wallet-response.ts';
import { WalletError } from '../errors/wallet-error.ts';
import { insertWallet } from '../repositories/wallet-repository.ts';
import { walletSetting } from './wallet-setting.ts';

const walletKeys = new WalletKeys(encryptSeed);

export async function createWallet(): Promise<WalletResponse> {
  const network = process.env.BITCOIN_NETWORK ?? 'mainnet';
  if (network !== 'mainnet' && network !== 'testnet') {
    throw new WalletError(500, 'BITCOIN_NETWORK must be mainnet or testnet');
  }
  const keyId = walletSetting('WALLET_KMS_KEY_ID');
  const tableName = walletSetting('WALLET_TABLE_NAME');
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const { extendedPublicKey, keyInfo, encryptedSeed } = await walletKeys.create(
    keyId,
    network,
  );

  const wallet = {
    id,
    extended_public_key: extendedPublicKey,
    created_at: createdAt,
  };
  await insertWallet(tableName, wallet, encryptedSeed, keyInfo);
  return wallet;
}
