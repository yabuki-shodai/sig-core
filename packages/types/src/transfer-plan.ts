import type { BitcoinNetwork } from "./bitcoin.ts";

export type SpendableInput = {
  txid: string;
  vout: number;
  value_sats: number;
  chain: 0 | 1;
  address_index: number;
};

export type TransferPlan = {
  id: string;
  network: BitcoinNetwork;
  inputs: SpendableInput[];
  fee_sats: number;
  change: {
    address: string;
    address_index: number;
    value_sats: number;
  } | null;
  psbt: string;
};
