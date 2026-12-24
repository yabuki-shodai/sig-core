import { describe, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EsploraClient } from '../clients/esplora-client.ts';
import { WalletRepository } from '../repositories/wallet-repository.ts';
import { WalletAddresses } from './wallet-addresses.ts';
import { GetWallet } from './get-wallet.ts';

const addresses = new WalletAddresses(new WalletRepository());
const service = new GetWallet(new EsploraClient(), addresses);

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
  vi.spyOn(addresses, 'read').mockReturnValue({
    changes: [],
    wallet: {
      id: wallet,
      network: 'testnet',
      first_receive_address: address,
      threshold: 2,
      signer_count: 2,
    },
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
  expect(await service.spendableInputs(wallet)).toEqual([
    { txid, vout: 0, value_sats: 800, chain: 0, address_index: 0 },
    { txid, vout: 1, value_sats: 200, chain: 0, address_index: 0 },
  ]);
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

describe('wallet with change', () => {
  const change = 'tb1qchange';
  const changePath = '/address/' + change;
  const changeOutput = { scriptpubkey_address: change, value: 50 };
  const send = {
    txid: 'b'.repeat(64),
    status: pending,
    vin: [{ prevout: own(800) }],
    vout: [other, changeOutput],
  };
  beforeEach(() => {
    vi.spyOn(addresses, 'read').mockReturnValue({
      wallet: {
        id: wallet,
        network: 'testnet',
        first_receive_address: address,
        threshold: 2,
        signer_count: 2,
      },
      changes: [{ address_index: 0, address: change }],
    });
    responses[path] = {
      address,
      chain_stats: stats(1000),
      mempool_stats: stats(0, 800),
    };
    responses[path + '/utxo'] = [{ ...output, vout: 1, value: 200 }];
    responses[changePath] = {
      address: change,
      chain_stats: stats(0),
      mempool_stats: stats(50),
    };
    responses[changePath + '/utxo'] = [
      { txid: send.txid, status: pending, vout: 1, value: 50 },
    ];
  });

  it('includes pending change and keeps the derivation path of each output', async () => {
    expect(await service.balance(wallet)).toMatchObject({
      confirmed_sats: 1000,
      pending_sats: -750,
      total_sats: 250,
      utxos: [
        { chain: 0, address_index: 0, address, value_sats: 200 },
        { chain: 1, address_index: 0, address: change, value_sats: 50 },
      ],
    });
  });

  it('使用済みの受取と未承認のお釣りを除き、承認後は導出位置を保持する', async () => {
    const receive = {
      txid,
      vout: 1,
      value_sats: 200,
      chain: 0,
      address_index: 0,
    };
    expect(await service.spendableInputs(wallet)).toEqual([receive]);

    responses[changePath] = {
      address: change,
      chain_stats: stats(50),
      mempool_stats: stats(0),
    };
    responses[changePath + '/utxo'] = [
      { txid: send.txid, status, vout: 1, value: 50 },
    ];
    expect(await service.spendableInputs(wallet)).toEqual([
      receive,
      { txid: send.txid, vout: 1, value_sats: 50, chain: 1, address_index: 0 },
    ]);
  });

  it('重複や一部の照会失敗時は送金候補を返さない', async () => {
    responses[changePath + '/utxo'] = [{ txid, status, vout: 1, value: 50 }];
    await expect(service.spendableInputs(wallet)).rejects.toMatchObject({
      status: 503,
    });
    delete responses[changePath + '/utxo'];
    await expect(service.spendableInputs(wallet)).rejects.toMatchObject({
      status: 503,
    });
  });

  it('does not report a partial balance or count the same output twice', async () => {
    responses[changePath + '/utxo'] = [{ txid, status, vout: 1, value: 50 }];
    await expect(service.balance(wallet)).rejects.toMatchObject({
      status: 503,
      response: { code: 'EXPLORER_UNAVAILABLE' },
    });
    delete responses[changePath];
    await expect(service.balance(wallet)).rejects.toMatchObject({
      status: 503,
    });
  });

  it('nets change once and includes transactions spending only change', async () => {
    const spend = {
      ...send,
      txid: 'c'.repeat(64),
      vin: [{ prevout: changeOutput }],
      vout: [other],
    };
    responses[path + '/txs'] = [send, deposit];
    responses[changePath + '/txs'] = [spend, send];
    const { transactions } = await service.transactions(wallet);
    expect(transactions).toMatchObject([
      { txid: send.txid, change_sats: -750 },
      { txid: spend.txid, change_sats: -50 },
      { txid, change_sats: 1000 },
    ]);
  });

  it('merges confirmed pages without passing another address cursor to Esplora', async () => {
    const page = Array.from({ length: 25 }, (_, i) => ({
      ...deposit,
      txid: String(i).padStart(64, '0'),
      status: { ...status, block_height: 98 - i },
    }));
    responses[path + '/txs'] = page;
    responses[path + '/txs/chain/' + page[24].txid] = [
      { ...deposit, status: { ...status, block_height: 60 } },
    ];
    responses[changePath + '/txs'] = [
      { ...send, status: { ...status, block_height: 99 } },
      page[0],
    ];
    const first = await service.transactions(wallet);
    expect(first.transactions).toHaveLength(25);
    expect(first.next).toBe(page[23].txid);
    const second = await service.transactions(wallet, first.next!);
    expect(second.transactions.map((tx) => tx.txid)).toEqual([
      page[24].txid,
      txid,
    ]);
    expect(second.next).toBeNull();
  });
});
