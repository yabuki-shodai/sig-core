type Entry = { txid: string; confirmations: number };
export type Utxo = Entry & {
  chain: 0 | 1;
  address_index: number;
  vout: number;
  value_sats: number;
};
export type Transaction = Entry & { block_time: number | null; change_sats: number };

export type Snapshot = {
  network: "testnet" | "mainnet";
  address: string;
  checked_at: string;
};

export type WalletBalanceResponse = Snapshot & {
  confirmed_sats: number;
  pending_sats: number;
  total_sats: number;
  utxos: Utxo[];
};

export type WalletTransactionsResponse = Snapshot & {
  transactions: Transaction[];
  next: string | null;
};

export function isTransactionId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

function nonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function validEntry(entry: Entry) {
  return entry != null && isTransactionId(entry.txid) && nonNegative(entry.confirmations);
}

function validUtxo(output: Utxo) {
  return (
    validEntry(output) &&
    (output.chain === 0 || output.chain === 1) &&
    nonNegative(output.address_index) &&
    nonNegative(output.vout) &&
    nonNegative(output.value_sats)
  );
}

function validTransaction(tx: Transaction) {
  return (
    validEntry(tx) &&
    Number.isSafeInteger(tx.change_sats) &&
    (tx.block_time === null ||
      (nonNegative(tx.block_time) && Number.isFinite(new Date(tx.block_time * 1000).getTime())))
  );
}

export function isSnapshot(
  value: unknown,
  network: Snapshot["network"],
  address: string,
): value is Snapshot {
  if (!value || typeof value !== "object") return false;
  const data = value as Snapshot;
  return (
    data.network === network &&
    data.address === address &&
    typeof data.checked_at === "string" &&
    Number.isFinite(Date.parse(data.checked_at))
  );
}

export function parseWalletBalance(value: Snapshot): WalletBalanceResponse | null {
  const data = value as WalletBalanceResponse;
  if (
    !nonNegative(data.confirmed_sats) ||
    !Number.isSafeInteger(data.pending_sats) ||
    !nonNegative(data.total_sats) ||
    !Array.isArray(data.utxos) ||
    !data.utxos.every(validUtxo)
  )
    return null;
  return data;
}

export function parseWalletTransactions(value: Snapshot): WalletTransactionsResponse | null {
  const data = value as WalletTransactionsResponse;
  if (
    !Array.isArray(data.transactions) ||
    !data.transactions.every(validTransaction) ||
    (data.next !== null && !isTransactionId(data.next))
  )
    return null;
  return data;
}
