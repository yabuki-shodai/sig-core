export type Stats = { funded_txo_sum: number; spent_txo_sum: number };
type Output = { scriptpubkey_address?: string; value: number };
export type Entry = {
  txid: string;
  status: { confirmed: boolean; block_height: number; block_time: number };
};
export type Transaction = Entry & {
  vin: { is_coinbase: boolean; prevout: Output }[];
  vout: Output[];
};

export type AddressResponse = {
  address: string;
  chain_stats: Stats;
  mempool_stats: Stats;
};

export type Utxo = Entry & {
  vout: number;
  value: number;
};
