import { ServiceUnavailableException } from '@nestjs/common';
import type { BitcoinNetwork } from 'types';

export function bitcoinNetwork(): BitcoinNetwork {
  const network = process.env.BITCOIN_NETWORK ?? 'testnet';
  if (network !== 'mainnet' && network !== 'testnet') {
    throw new ServiceUnavailableException('Invalid BITCOIN_NETWORK');
  }
  return network;
}
