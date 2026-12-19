export type BitcoinNetwork = "testnet" | "mainnet";

export interface KeyInfo {
  id: string;
  network: BitcoinNetwork;
  master_fingerprint: string;
  derivation_path: string;
  account_extended_public_key: string;
}
