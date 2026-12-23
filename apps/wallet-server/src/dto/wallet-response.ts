import type { BitcoinNetwork } from 'types';

export type WalletResponse = {
  id: string;
  network: BitcoinNetwork;
  threshold: 2;
  signer_count: 2;
  first_receive_address: string;
};
