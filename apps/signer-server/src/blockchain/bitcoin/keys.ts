import { HDKey } from '@scure/bip32';

export type BitcoinNetwork = 'mainnet' | 'testnet';

const testnetVersions = { public: 0x043587cf, private: 0x04358394 };

export function deriveMasterXpub(
  seed: Uint8Array,
  network: BitcoinNetwork,
): string {
  const versions = network === 'testnet' ? testnetVersions : undefined;
  const masterKey = HDKey.fromMasterSeed(seed, versions);
  try {
    return masterKey.publicExtendedKey;
  } finally {
    masterKey.wipePrivateData();
  }
}
