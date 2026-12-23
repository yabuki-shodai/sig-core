import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { multisigAddress } from 'bitcoin';
import { bitcoinNetwork } from '../configs/bitcoin.js';
import type { KeyInfo } from 'types';

function verifySigner(slot: 'A' | 'B', key: KeyInfo) {
  const id = process.env[`SIGNER_${slot}_ID`];
  const network = bitcoinNetwork();
  const kind = network === 'mainnet' ? 'XPUB' : 'TPUB';
  const trustedKey = process.env[`SIGNER_${slot}_${kind}`];
  if (!id || !trustedKey) {
    throw new ServiceUnavailableException(`Signer ${slot} not configured`);
  }
  if (
    key?.id !== id ||
    key.network !== network ||
    key.account_extended_public_key !== trustedKey
  ) {
    throw new ConflictException(`Signer ${slot} does not match configuration`);
  }
}

export function firstAddress(a: KeyInfo, b: KeyInfo) {
  verifySigner('A', a);
  verifySigner('B', b);
  try {
    return multisigAddress(a, b, 0, 0);
  } catch {
    throw new ConflictException('Invalid signer pair');
  }
}
