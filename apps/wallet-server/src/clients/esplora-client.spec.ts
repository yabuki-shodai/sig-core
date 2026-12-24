import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EsploraClient } from './esplora-client.ts';

const client = new EsploraClient();
const tx = { txid: 'ab'.repeat(32), raw_tx: '020000000001' };
const send = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv('BITCOIN_NETWORK', 'testnet');
  vi.stubEnv('TESTNET_ESPLORA_URL', 'https://explorer.invalid/testnet/api/');
  vi.stubEnv('MAINNET_ESPLORA_URL', 'https://main.invalid/api');
  vi.stubGlobal('fetch', send);
});
afterEach(() => {
  send.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('EsploraClient.broadcast', () => {
  it('対象ネットワークの /tx に確定取引だけを送り、txidの一致を確認する', async () => {
    send.mockResolvedValueOnce(new Response(tx.txid + '\n'));
    await expect(client.broadcast('testnet', tx)).resolves.toBe('accepted');
    expect(send).toHaveBeenCalledTimes(1);
    const [url, options] = send.mock.calls[0];
    expect(url).toBe('https://explorer.invalid/testnet/api/tx');
    expect(options).toMatchObject({
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: tx.raw_tx,
      redirect: 'error',
    });
    expect(options?.signal).toBeInstanceOf(AbortSignal);
  });

  it('ネットワーク不一致は送信前に拒否する', async () => {
    expect(() => client.assertBroadcastConfigured('mainnet')).toThrow(
      'Bitcoin network mismatch',
    );
    await expect(client.broadcast('mainnet', tx)).rejects.toThrow(
      'Bitcoin network mismatch',
    );
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    '',
    'broken',
    'http://host.invalid',
    'https://u:p@host.invalid',
    'https://host.invalid/api?q=1',
    'https://host.invalid/#fragment',
  ])('送信先の設定不備では送信しない %s', async (url) => {
    vi.stubEnv('TESTNET_ESPLORA_URL', url);
    expect(() => client.assertBroadcastConfigured('testnet')).toThrow(
      'Bitcoin explorer unavailable',
    );
    await expect(client.broadcast('testnet', tx)).rejects.toThrow(
      'Bitcoin explorer unavailable',
    );
    expect(send).not.toHaveBeenCalled();
  });

  it('ローカルテスト用のHTTP接続を許可する', async () => {
    vi.stubEnv('TESTNET_ESPLORA_URL', 'http://localhost:3002');
    send.mockResolvedValueOnce(new Response(tx.txid));
    await expect(client.broadcast('testnet', tx)).resolves.toBe('accepted');
  });

  it.each([
    'TX decode failed',
    'sendrawtransaction RPC error: bad-txns-inputs-duplicate',
  ])('恒久的な不正取引の明示的な拒否を識別する %s', async (body) => {
    send.mockResolvedValueOnce(new Response(body, { status: 400 }));
    await expect(client.broadcast('testnet', tx)).resolves.toBe('rejected');
  });

  it.each([
    [200, 'bc'.repeat(32)],
    [200, ''],
    [400, 'txn-already-known'],
    [400, 'bad-txns-inputs-missingorspent'],
    [400, 'txn-mempool-conflict'],
    [400, 'unknown'],
    [429, 'retry later'],
    [503, 'TX decode failed'],
  ] as const)(
    '不確定な応答(%i %s)では予約を解除させない',
    async (status, body) => {
      send.mockResolvedValueOnce(new Response(body, { status }));
      await expect(client.broadcast('testnet', tx)).resolves.toBe('unknown');
      expect(send).toHaveBeenCalledTimes(1);
    },
  );

  it('タイムアウト後に自動再送しない', async () => {
    send.mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'));
    await expect(client.broadcast('testnet', tx)).resolves.toBe('unknown');
    expect(send).toHaveBeenCalledTimes(1);
  });
});
