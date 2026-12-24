import { HDKey } from '@scure/bip32';

import { accountPath, testnetVersions } from 'bitcoin';
import type { BitcoinNetwork } from 'types';

export function deriveWalletKeys(seed: Uint8Array, network: BitcoinNetwork) {
  const versions = network === 'testnet' ? testnetVersions : undefined;
  const masterKey = HDKey.fromMasterSeed(seed, versions);
  try {
    return derivePublicKeys(masterKey, network);
  } finally {
    masterKey.wipePrivateData();
  }
}

export function derivePublicKeys(masterKey: HDKey, network: BitcoinNetwork) {
  const path = accountPath(network);
  let key = masterKey;
  try {
    for (const segment of path.split('/').slice(1)) {
      const next = key.deriveChild(0x80000000 + Number(segment.slice(0, -1)));
      if (key !== masterKey) key.wipePrivateData();
      key = next;
    }
    return {
      extendedPublicKey: masterKey.publicExtendedKey,
      keyInfo: {
        network,
        master_fingerprint: masterKey.fingerprint.toString(16).padStart(8, '0'),
        derivation_path: path,
        account_extended_public_key: key.publicExtendedKey,
      },
    };
  } finally {
    key.wipePrivateData();
  }
}
