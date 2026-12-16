import type { WalletResponse } from '../dto/wallet-response.ts';
import { WalletError } from '../errors/wallet-error.ts';
import { getStoredWallet } from '../repositories/wallet-repository.ts';
import { walletSetting } from './wallet-setting.ts';

export async function getWallet(): Promise<WalletResponse> {
  const tableName = walletSetting('WALLET_TABLE_NAME');
  const wallet = await getStoredWallet(tableName);
  if (!wallet) {
    throw new WalletError(404, 'Wallet not found');
  }
  return wallet;
}
