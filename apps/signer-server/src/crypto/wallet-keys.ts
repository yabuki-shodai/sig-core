import { randomBytes } from 'node:crypto';
import type { BitcoinNetwork } from 'types';
import { deriveWalletKeys } from '../blockchain/bitcoin/keys.ts';
import { WalletError } from '../errors/wallet-error.ts';

type EncryptSeed = (keyId: string, seed: Uint8Array) => Promise<Uint8Array>;

export class WalletKeys {
  private readonly encryptSeed: EncryptSeed;

  constructor(encryptSeed: EncryptSeed) {
    this.encryptSeed = encryptSeed;
  }

  async create(keyId: string, network: BitcoinNetwork) {
    const seed = randomBytes(32);
    try {
      const keys = deriveWalletKeys(seed, network);
      const encryptedSeed = await this.encryptSeed(keyId, seed);
      return { ...keys, encryptedSeed };
    } catch {
      throw new WalletError(500, 'Wallet seed derivation or encryption failed');
    } finally {
      seed.fill(0);
    }
  }
}
