import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { testnetAddress } from 'bitcoin';
import type { KeyInfo } from 'types';

function verifySigner(slot: 'A' | 'B', key: KeyInfo) {
  const id = process.env[`SIGNER_${slot}_ID`];
  const tpub = process.env[`SIGNER_${slot}_TPUB`];
  if (!id || !tpub) {
    throw new ServiceUnavailableException(`Signer ${slot} not configured`);
  }
  if (key?.id !== id || key.account_extended_public_key !== tpub) {
    throw new ConflictException(`Signer ${slot} does not match configuration`);
  }
}

export function firstAddress(a: KeyInfo, b: KeyInfo) {
  verifySigner('A', a);
  verifySigner('B', b);
  try {
    return testnetAddress(a, b, 0, 0);
  } catch {
    throw new ConflictException('Invalid signer pair');
  }
}
