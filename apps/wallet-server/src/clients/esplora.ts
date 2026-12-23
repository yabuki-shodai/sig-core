import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';

import type { WalletResponse } from '../dto/wallet-response.js';

// Bitcoin Core src/kernel/chainparams.cpp. Check the chain before sending an address.
const genesis = {
  mainnet: ['000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f'],
  testnet: [
    '000000000933ea01ad0ee984209779baaec3ced90fa3f408719526f8d77f4943',
    '00000000da84f2bafbbc53dee25a72ae507ff4914b867c565be350b0da8bf043',
  ],
};

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid Esplora response');
}

function record(value: unknown) {
  check(value && typeof value === 'object' && !Array.isArray(value));
  return value as Record<string, unknown>;
}

function integer(value: unknown) {
  check(typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
  return value;
}

function net(stats: unknown) {
  const data = record(stats);
  return integer(data.funded_txo_sum) - integer(data.spent_txo_sum);
}

const hash = /^[0-9a-f]{64}$/;
function entry(value: unknown, tip: number) {
  const item = record(value);
  const { txid } = item;
  check(typeof txid === 'string' && hash.test(txid));
  const status = record(item.status);
  check(typeof status.confirmed === 'boolean');
  const height = status.confirmed ? integer(status.block_height) : null;
  check(height === null || height <= tip);
  return { txid, confirmations: height === null ? 0 : tip - height + 1 };
}

function amount(value: unknown, address: string) {
  const output = record(value);
  check(
    output.scriptpubkey_address === undefined ||
      typeof output.scriptpubkey_address === 'string',
  );
  return output.scriptpubkey_address === address ? integer(output.value) : 0;
}

function transaction(value: unknown, tip: number, address: string) {
  const tx = record(value);
  const info = entry(tx, tip);
  check(Array.isArray(tx.vin) && Array.isArray(tx.vout));
  let received = 0;
  let spent = 0;
  for (const input of tx.vin) {
    const vin = record(input);
    if (vin.is_coinbase !== true) spent += amount(vin.prevout, address);
  }
  for (const output of tx.vout) received += amount(output, address);
  check(Number.isSafeInteger(received) && Number.isSafeInteger(spent));
  const block_time = info.confirmations
    ? integer(record(tx.status).block_time)
    : null;
  return { ...info, block_time, change_sats: received - spent };
}

export async function readActivity(
  {
    network,
    first_receive_address: address,
  }: Pick<WalletResponse, 'network' | 'first_receive_address'>,
  after?: string,
) {
  if (after !== undefined && (typeof after !== 'string' || !hash.test(after)))
    throw new BadRequestException('Invalid transaction cursor');
  const url =
    network === 'mainnet'
      ? process.env.MAINNET_ESPLORA_URL
      : process.env.TESTNET_ESPLORA_URL;
  const base = url?.trim().replace(/\/+$/, '');
  if (!base)
    throw new ServiceUnavailableException('Bitcoin explorer not configured');
  const signal = AbortSignal.timeout(10000);
  async function get(path: string): Promise<unknown> {
    const response = await fetch(base + path, { signal, redirect: 'error' });
    check(response.ok);
    return response.json();
  }

  try {
    const block = await fetch(base + '/block-height/0', {
      signal,
      redirect: 'error',
    });
    check(block.ok && genesis[network].includes((await block.text()).trim()));
    const path = '/address/' + encodeURIComponent(address);
    const [height, summary, outputs, history] = await Promise.all([
      get('/blocks/tip/height'),
      get(path),
      get(path + '/utxo'),
      get(path + '/txs' + (after ? '/chain/' + after : '')),
    ]);
    const tip = integer(height);
    const stats = record(summary);
    check(
      stats.address === address &&
        Array.isArray(outputs) &&
        Array.isArray(history),
    );
    const confirmed_sats = integer(net(stats.chain_stats));
    const pending_sats = net(stats.mempool_stats);
    const total_sats = integer(confirmed_sats + pending_sats);
    const utxos = outputs.map((output: unknown) => ({
      ...entry(output, tip),
      vout: integer(record(output).vout),
      value_sats: integer(record(output).value),
    }));
    // Different endpoints can briefly disagree during a new block or mempool change.
    check(
      new Set(utxos.map((u) => u.txid + ':' + u.vout)).size === utxos.length,
    );
    check(utxos.reduce((sum, u) => sum + u.value_sats, 0) === total_sats);
    const transactions = history.map((tx: unknown) =>
      transaction(tx, tip, address),
    );
    const confirmed = transactions.filter((tx) => tx.confirmations > 0);
    const last = confirmed.at(-1);
    const more =
      last &&
      confirmed.length === 25 &&
      (after || integer(record(stats.chain_stats).tx_count) > 25);
    return {
      network,
      address,
      confirmed_sats,
      pending_sats,
      total_sats,
      utxos,
      transactions,
      next: more ? last.txid : null,
      checked_at: new Date().toISOString(),
    };
  } catch {
    throw new ServiceUnavailableException('Bitcoin activity unavailable');
  }
}
