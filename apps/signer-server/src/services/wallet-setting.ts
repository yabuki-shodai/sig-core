import { WalletError } from '../errors/wallet-error.ts';

export function walletSetting(
  name: 'WALLET_KMS_KEY_ID' | 'WALLET_TABLE_NAME',
): string {
  const value = process.env[name];
  if (!value?.trim()) {
    throw new WalletError(500, `${name} is missing or empty`);
  }
  return value;
}
