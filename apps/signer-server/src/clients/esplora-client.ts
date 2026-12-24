import { WalletError } from '../errors/wallet-error.ts';

export async function confirmedOutputs(
  txid: string,
  signal: AbortSignal,
): Promise<unknown[]> {
  try {
    const url = new URL(process.env.ESPLORA_URL ?? '');
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !/^[a-f0-9]{64}$/.test(txid)
    )
      throw new Error('Invalid Esplora request');
    url.pathname = url.pathname.replace(/\/+$/, '') + '/tx/' + txid;
    const response = await fetch(url, { redirect: 'error', signal });
    if (response.status !== 200) throw new Error('Esplora lookup failed');
    const tx: unknown = await response.json();
    if (
      !tx ||
      typeof tx !== 'object' ||
      !('txid' in tx) ||
      tx.txid !== txid ||
      !('status' in tx) ||
      !tx.status ||
      typeof tx.status !== 'object' ||
      !('confirmed' in tx.status) ||
      tx.status.confirmed !== true ||
      !('vout' in tx) ||
      !Array.isArray(tx.vout)
    )
      throw new Error('No confirmed outputs');
    const outputs: unknown[] = tx.vout;
    return outputs;
  } catch {
    throw new WalletError(500, 'Parent transaction unavailable');
  }
}
