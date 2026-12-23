import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EsploraClient } from '../clients/esplora-client.ts';
import { WalletRepository } from '../repositories/wallet-repository.ts';
import { GetWallet } from './get-wallet.ts';

const service = new GetWallet(new EsploraClient(), new WalletRepository());

const address = 'tb1qexample';
const wallet = 'wallet';
const base = 'https://test.invalid/api';
const path = '/address/' + address;
const txid = 'a'.repeat(64);
const status = { confirmed: true, block_height: 98, block_time: 1700000000 };
const pending = { confirmed: false };
const own = (value: number) => ({ scriptpubkey_address: address, value });
const other = { scriptpubkey_address: 'other', value: 5000 };
const deposit = {
  txid,
  status,
  vin: [{ prevout: other }],
  vout: [own(800), own(200), other],
};
const output = { txid, status, vout: 0, value: 800 };
const stats = (funded_txo_sum: number, spent_txo_sum = 0, tx_count = 1) => ({
  funded_txo_sum,
  spent_txo_sum,
  tx_count,
});
let responses: Record<string, unknown>;
beforeEach(() => {
  vi.stubEnv('BITCOIN_NETWORK', 'testnet');
  vi.spyOn(service, 'get').mockReturnValue({
    id: wallet,
    network: 'testnet',
    first_receive_address: address,
    threshold: 2,
    signer_count: 2,
  });
  vi.stubEnv('TESTNET_ESPLORA_URL', base + '/');
  responses = {
    '/blocks/tip/height': 100,
    [path]: {
      address,
      chain_stats: stats(1000),
      mempool_stats: stats(0, 0, 0),
    },
    [path + '/utxo']: [output, { ...output, vout: 1, value: 200 }],
    [path + '/txs']: [deposit],
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const key = url.slice(base.length);
      if (!url.startsWith(base) || !(key in responses))
        return new Response(null, { status: 503 });
      return Response.json(responses[key]);
    }),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('tracks pending deposits, confirmation depth and multiple outputs', async () => {
  const id = 'b'.repeat(64);
  responses[path] = {
    address,
    chain_stats: stats(1000),
    mempool_stats: stats(10),
  };
  responses[path + '/utxo'] = [
    output,
    { ...output, vout: 1, value: 200 },
    { txid: id, status: pending, vout: 0, value: 10 },
  ];
  responses[path + '/txs'] = [
    { ...deposit, txid: id, status: pending, vout: [own(10)] },
    deposit,
  ];
  expect(await service.balance(wallet)).toMatchObject({
    confirmed_sats: 1000,
    pending_sats: 10,
    total_sats: 1010,
  });
  expect(await service.transactions(wallet)).toMatchObject({
    transactions: [
      { change_sats: 10, confirmations: 0, block_time: null },
      { change_sats: 1000, confirmations: 3 },
    ],
  });
});

it('deducts unconfirmed spends net of change', async () => {
  const id = 'c'.repeat(64);
  responses[path] = {
    address,
    chain_stats: stats(1000),
    mempool_stats: stats(50, 800),
  };
  responses[path + '/utxo'] = [
    { ...output, vout: 1, value: 200 },
    { txid: id, status: pending, vout: 0, value: 50 },
  ];
  responses[path + '/txs'] = [
    {
      txid: id,
      status: pending,
      vin: [{ prevout: own(800) }],
      vout: [own(50), other],
    },
    deposit,
  ];
  const result = await service.balance(wallet);
  expect(result.total_sats).toBe(250);
  expect((await service.transactions(wallet)).transactions[0].change_sats).toBe(
    -750,
  );
});

it('pages through confirmed history using the last confirmed txid', async () => {
  responses[path] = {
    address,
    chain_stats: stats(1000, 0, 26),
    mempool_stats: stats(0, 0, 0),
  };
  responses[path + '/txs'] = Array.from({ length: 25 }, (_, i) => ({
    ...deposit,
    txid: String(i).padStart(64, '0'),
  }));
  const cursor = '24'.padStart(64, '0');
  responses[path + '/txs/chain/' + cursor] = [deposit];
  expect((await service.transactions(wallet)).next).toBe(cursor);
  expect((await service.transactions(wallet, cursor)).next).toBeNull();
  await expect(service.transactions(wallet, '../')).rejects.toMatchObject({
    status: 400,
  });
});

it.each([[], [output, { ...output, value: 200 }], [{ ...output, value: 1.2 }]])(
  'rejects inconsistent outputs %#',
  async (...outputs) => {
    responses[path + '/utxo'] = outputs;
    await expect(service.balance(wallet)).rejects.toMatchObject({
      status: 503,
    });
  },
);

it('does not convert an outage into an empty wallet', async () => {
  delete responses[path];
  await expect(service.balance(wallet)).rejects.toMatchObject({
    status: 503,
  });
});

it('loads balances without requesting history', async () => {
  delete responses[path + '/txs'];
  expect((await service.balance(wallet)).total_sats).toBe(1000);
  expect(fetch).toHaveBeenCalledTimes(3);
});

it('loads history without requesting balances or UTXOs', async () => {
  delete responses[path];
  delete responses[path + '/utxo'];
  expect((await service.transactions(wallet)).transactions).toHaveLength(1);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('does not fall back to a testnet endpoint on mainnet', async () => {
  vi.stubEnv('BITCOIN_NETWORK', 'mainnet');
  vi.stubEnv('MAINNET_ESPLORA_URL', undefined);
  await expect(service.balance(wallet)).rejects.toMatchObject({ status: 503 });
  expect(fetch).not.toHaveBeenCalled();
});
