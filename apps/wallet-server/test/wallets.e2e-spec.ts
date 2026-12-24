import { EsploraClient } from '../src/clients/esplora-client.ts';
import { CognitoClient } from '../src/clients/cognito-client.ts';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import type { INestApplication } from '@nestjs/common';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { multisigAddress } from 'bitcoin';
import { deriveWalletKeys } from '../../signer-server/src/blockchain/bitcoin/keys.ts';
import { AppModule } from '../src/app.module.ts';

function fixture(n: number) {
  return deriveWalletKeys(Buffer.alloc(32, n), 'testnet');
}
const first = fixture(1);
const a = { id: 'signer-a', ...first.keyInfo };
const b = { id: 'signer-b', ...fixture(2).keyInfo };
// Independent BIP32 derivation with Node ECDH, checked with bitcoinjs-lib p2ms + p2wsh.
const expected =
  'tb1q6pwz3zlj3gx57yxqufuvxg277ftw8qenplzh6cvt6kscsxk6vp9sxlt4gt';

describe('Bitcoin wallet registration', () => {
  let app: INestApplication;
  let second: unknown;
  let status: number;
  let calls: number;
  let dbDir: string | undefined;
  const post = () =>
    request
      .agent(app.getHttpServer())
      .set('X-API-Key', 'test-api-key')
      .post('/wallets')
      .set('Authorization', 'Bearer admin');

  const issueChange = (id: string, role = 'admin') =>
    request(app.getHttpServer())
      .post('/wallets/' + id + '/change-addresses')
      .set('X-API-Key', 'test-api-key')
      .set('Authorization', 'Bearer ' + role);

  beforeEach(async () => {
    second = b;
    calls = 0;
    status = 200;
    for (const [name, value] of Object.entries({
      BITCOIN_NETWORK: 'testnet',
      MAINNET_WALLET_DB_PATH: ':memory:',
      WALLET_DB_PATH: ':memory:',
      SIGNER_A_URL: 'https://a.invalid/dev',
      SIGNER_B_URL: 'https://b.invalid/dev',
      SIGNER_A_ID: a.id,
      SIGNER_B_ID: b.id,
      SIGNER_A_TPUB: a.account_extended_public_key,
      SIGNER_B_TPUB: b.account_extended_public_key,
      AWS_ACCESS_KEY_ID: 'test',
      AWS_SECRET_ACCESS_KEY: 'test',
    }))
      vi.stubEnv(name, value);
    vi.stubEnv('AWS_PROFILE', undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (req: Request) => {
        calls++;
        expect(req.headers.get('authorization')).toContain(
          '/execute-api/aws4_request',
        );
        if (req.url === 'https://a.invalid/dev/wallet/key-info')
          return Response.json(a);
        expect(req.url).toBe('https://b.invalid/dev/wallet/key-info');
        return Response.json(second, { status });
      }),
    );
    vi.spyOn(CognitoClient.prototype, 'checkSession').mockResolvedValue(
      undefined,
    );
    vi.spyOn(CognitoJwtVerifier, 'create').mockReturnValue({
      verify: async (token: string) => {
        if (!['admin', 'reader', 'other'].includes(token))
          throw new Error('invalid token');
        return {
          sub: 'id',
          exp: Math.floor(Date.now() / 1000) + 900,
          username: token,
          'cognito:groups': ['wallet-' + token],
        };
      },
    } as unknown as ReturnType<typeof CognitoJwtVerifier.create>);
    await startApp();
  });

  async function startApp() {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  }

  afterEach(async () => {
    await app.close();
    if (dbDir) {
      rmSync(dbDir, { recursive: true });
      dbDir = undefined;
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each(['balance', 'transactions'])(
    'restricts %s to wallet roles and queries the verified address',
    async (resource) => {
      const { body: wallet } = await post().expect(201);
      const query = (role: string) =>
        request(app.getHttpServer())
          .get('/wallets/' + wallet.id + '/' + resource)
          .set('X-API-Key', 'test-api-key')
          .set('Authorization', 'Bearer ' + role);
      await query('other').expect(403);
      vi.stubEnv('TESTNET_ESPLORA_URL', 'https://explorer.invalid');
      const empty = { funded_txo_sum: 0, spent_txo_sum: 0, tx_count: 0 };
      const responses: Record<string, unknown> = {
        '/blocks/tip/height': 100,
        ['/address/' + expected]: {
          address: expected,
          chain_stats: empty,
          mempool_stats: empty,
        },
        ['/address/' + expected + '/utxo']: [],
        ['/address/' + expected + '/txs']: [],
      };
      vi.stubGlobal('fetch', async (url: string) =>
        Response.json(responses[new URL(url).pathname]),
      );
      const result = await query('reader')
        .expect(200)
        .expect('Cache-Control', 'no-store');
      expect(result.body.address).toBe(expected);
      if (resource === 'balance')
        expect(result.body).toMatchObject({ total_sats: 0, utxos: [] });
      else expect(result.body).toMatchObject({ transactions: [], next: null });
    },
  );

  it('registers and reads a mainnet wallet and queries only the mainnet explorer', async () => {
    vi.stubEnv('BITCOIN_NETWORK', 'mainnet');
    const mainA = {
      id: a.id,
      ...deriveWalletKeys(Buffer.alloc(32, 1), 'mainnet').keyInfo,
    };
    const mainB = {
      id: b.id,
      ...deriveWalletKeys(Buffer.alloc(32, 2), 'mainnet').keyInfo,
    };
    vi.stubEnv('SIGNER_A_XPUB', mainA.account_extended_public_key);
    vi.stubEnv('SIGNER_B_XPUB', mainB.account_extended_public_key);
    vi.stubEnv('MAINNET_ESPLORA_URL', 'https://main.invalid/api');
    expect(
      (await post().set('X-Bitcoin-Network', 'testnet').expect(409)).body.code,
    ).toBe('NETWORK_MISMATCH');
    await post().expect(409);
    expect(calls).toBe(0);
    const register = () => post().set('X-Bitcoin-Network', 'mainnet');
    await register().expect(409);
    vi.stubGlobal('fetch', async (req: Request) =>
      Response.json(req.url.includes('a.invalid') ? mainA : mainB),
    );
    const { body: wallet } = await register().expect(201);
    await register().expect(200, wallet);
    expect(wallet.network).toBe('mainnet');
    const submit = (destination: string) =>
      request(app.getHttpServer())
        .post('/wallets/' + wallet.id + '/transfer-requests')
        .set('X-API-Key', 'test-api-key')
        .set('Authorization', 'Bearer admin')
        .set('X-Bitcoin-Network', 'mainnet')
        .send({ destination, amount_sats: 10000, fee_rate_sat_vb: 1 });
    await submit(expected).expect(400);
    await submit('1BoatSLRHtKNngkdXEeobR76b53LETtpyT').expect(201);
    const address = wallet.first_receive_address;
    expect(address).toMatch(/^bc1q[a-z0-9]{58}$/);
    await issueChange(wallet.id).expect(409);
    const change = multisigAddress(mainA, mainB, 1, 0);
    await issueChange(wallet.id)
      .set('X-Bitcoin-Network', 'mainnet')
      .expect(201, { chain: 1, address_index: 0, address: change });
    expect(address).toBe(multisigAddress(mainB, mainA, 0, 0));
    expect(() => multisigAddress(mainA, b, 0, 0)).toThrow();
    expect(() =>
      multisigAddress(
        {
          ...mainA,
          account_extended_public_key: a.account_extended_public_key,
        },
        mainB,
        0,
        0,
      ),
    ).toThrow();
    const stats = { funded_txo_sum: 0, spent_txo_sum: 0, tx_count: 0 };
    const txid = 'a'.repeat(64);
    const status = { confirmed: false };
    const data: Record<string, unknown> = {
      ['/address/' + change]: {
        address: change,
        chain_stats: { ...stats, funded_txo_sum: 45 },
        mempool_stats: stats,
      },
      ['/address/' + change + '/utxo']: [
        {
          txid: 'c'.repeat(64),
          status: { confirmed: true, block_height: 99 },
          value: 45,
          vout: 1,
        },
      ],
      ['/address/' + change + '/txs']: [],
      '/blocks/tip/height': 100,
      ['/address/' + address]: {
        address,
        chain_stats: stats,
        mempool_stats: { ...stats, funded_txo_sum: 123, tx_count: 1 },
      },
      ['/address/' + address + '/utxo']: [
        { txid, status, value: 123, vout: 0 },
      ],
      ['/address/' + address + '/txs']: [
        {
          txid,
          status,
          vin: [{ prevout: { scriptpubkey_address: 'other', value: 150 } }],
          vout: [{ scriptpubkey_address: address, value: 123 }],
        },
      ],
    };
    vi.stubGlobal('fetch', async (url: string) => {
      const base = 'https://main.invalid/api';
      if (!url.startsWith(base)) throw new Error('Wrong explorer');
      return Response.json(data[url.slice(base.length)]);
    });
    const read = (path: string) =>
      request(app.getHttpServer())
        .get(path)
        .set('X-API-Key', 'test-api-key')
        .set('Authorization', 'Bearer reader');
    await read('/wallets').expect(200, [wallet]);
    const balance = await read('/wallets/' + wallet.id + '/balance').expect(
      200,
    );
    expect(balance.body).toMatchObject({
      network: 'mainnet',
      address,
      total_sats: 168,
      pending_sats: 123,
      utxos: [
        { chain: 0, value_sats: 123 },
        {
          chain: 1,
          address_index: 0,
          address: change,
          value_sats: 45,
          confirmations: 2,
        },
      ],
    });
    const history = await read(
      '/wallets/' + wallet.id + '/transactions',
    ).expect(200);
    expect(history.body).toMatchObject({
      network: 'mainnet',
      address,
      transactions: [{ change_sats: 123 }],
    });
  });

  it('allocates distinct change paths, persists them and rejects tampering', async () => {
    dbDir = mkdtempSync(join(tmpdir(), 'sig-wallet-'));
    const path = join(dbDir, 'wallet.sqlite');
    vi.stubEnv('WALLET_DB_PATH', path);
    const { body: wallet } = await post().expect(201);
    await issueChange(wallet.id, 'reader').expect(403);
    await issueChange(wallet.id)
      .set('X-Bitcoin-Network', 'mainnet')
      .expect(409);
    await issueChange('missing').expect(404);
    const issued = await Promise.all([
      issueChange(wallet.id).expect(201),
      issueChange(wallet.id).expect(201),
    ]);
    const rows = [0, 1].map((index) => ({
      chain: 1,
      address_index: index,
      address: multisigAddress(a, b, 1, index),
    }));
    expect(issued.map((r) => r.body)).toEqual(expect.arrayContaining(rows));
    expect(calls).toBe(2);
    const db = new DatabaseSync(path);
    try {
      expect(
        db
          .prepare(
            'SELECT chain,address_index,address FROM wallet_addresses WHERE wallet_id=? ORDER BY chain,address_index',
          )
          .all(wallet.id),
      ).toEqual([{ chain: 0, address_index: 0, address: expected }, ...rows]);
      db.exec(
        "UPDATE wallet_addresses SET address='bad' WHERE chain=1 AND address_index=0",
      );
      await issueChange(wallet.id).expect(409);
      await request(app.getHttpServer())
        .get('/wallets/' + wallet.id + '/balance')
        .set('X-API-Key', 'test-api-key')
        .set('Authorization', 'Bearer reader')
        .expect(409);
      expect(calls).toBe(2);
    } finally {
      db.close();
    }
  });

  it('stores transfer requests under the signed-in admin and lists newest first for readers', async () => {
    dbDir = mkdtempSync(join(tmpdir(), 'sig-wallet-'));
    const path = join(dbDir, 'wallet.sqlite');
    vi.stubEnv('WALLET_DB_PATH', path);
    const { body: wallet } = await post().expect(201);
    const endpoint = '/wallets/' + wallet.id + '/transfer-requests';
    const list = (token: string) =>
      request(app.getHttpServer())
        .get(endpoint)
        .set('X-API-Key', 'test-api-key')
        .set('Authorization', 'Bearer ' + token);
    const submit = (token: string, network = 'testnet') =>
      request(app.getHttpServer())
        .post(endpoint)
        .set('X-API-Key', 'test-api-key')
        .set('Authorization', 'Bearer ' + token)
        .set('X-Bitcoin-Network', network);
    const input = {
      destination: multisigAddress(a, b, 0, 1),
      amount_sats: 123456,
      fee_rate_sat_vb: 2,
    };
    await submit('reader').send(input).expect(403);
    await submit('admin', 'mainnet').send(input).expect(409);
    await list('other').expect(403);
    for (const invalid of [
      { amount_sats: 0 },
      { amount_sats: 1.1 },
      { amount_sats: '10' },
      { amount_sats: 2100000000000001 },
      { fee_rate_sat_vb: 0 },
      { fee_rate_sat_vb: -1 },
      { fee_rate_sat_vb: 1.5 },
      { destination: input.destination + 'a' },
      { destination: '1BoatSLRHtKNngkdXEeobR76b53LETtpyT' },
    ])
      await submit('admin')
        .send({ ...input, ...invalid })
        .expect(400);
    await list('reader').expect(200, []);
    const first = await submit('admin')
      .send({ ...input, requested_by: 'fake', status: 'approved' })
      .expect(201);
    expect(first.body).toMatchObject({
      ...input,
      wallet_id: wallet.id,
      requested_by: 'admin',
      status: 'pending',
      id: expect.any(String),
      created_at: expect.any(String),
    });
    const second = await submit('admin')
      .send({ ...input, amount_sats: 222 })
      .expect(201);
    await list('reader').expect(200, [second.body, first.body]);
    const db = new DatabaseSync(path, { readOnly: true });
    try {
      expect(
        db.prepare('SELECT count(*) AS n FROM transfer_requests').get(),
      ).toEqual({ n: 2 });
      expect(
        db
          .prepare('SELECT count(*) AS n FROM wallet_addresses WHERE chain=1')
          .get(),
      ).toEqual({ n: 0 });
    } finally {
      db.close();
    }
    expect(calls).toBe(2);
  });

  describe('送金案の作成と申請詳細', () => {
    let path: string;
    let base: string;
    let requestId: string;
    let broadcastSpy: ReturnType<typeof vi.spyOn>;
    const prepare = (role = 'admin', url = base + '/' + requestId + '/prepare') =>
      request(app.getHttpServer())
        .post(url)
        .set('X-API-Key', 'test-api-key')
        .set('Authorization', 'Bearer ' + role);

    beforeEach(async () => {
      broadcastSpy = vi.spyOn(EsploraClient.prototype, 'broadcast');
      dbDir = mkdtempSync(join(tmpdir(), 'sig-transfer-'));
      path = join(dbDir, 'wallet.sqlite');
      vi.stubEnv('WALLET_DB_PATH', path);
      const { body: wallet } = await post().expect(201);
      base = '/wallets/' + wallet.id + '/transfer-requests';
      const { body } = await request(app.getHttpServer())
        .post(base)
        .set('X-API-Key', 'test-api-key')
        .set('Authorization', 'Bearer admin')
        .set('X-Bitcoin-Network', 'testnet')
        .send({
          destination: multisigAddress(a, b, 0, 1),
          amount_sats: 10000,
          fee_rate_sat_vb: 2,
        })
        .expect(201);
      requestId = body.id;
      vi.stubEnv('TESTNET_ESPLORA_URL', 'https://explorer.invalid');
    });

    function fund(value: number) {
      const empty = { funded_txo_sum: 0, spent_txo_sum: 0, tx_count: 0 };
      const status = { confirmed: true, block_height: 98, block_time: 1700000000 };
      const responses: Record<string, unknown> = {
        '/blocks/tip/height': 100,
        ['/address/' + expected]: {
          address: expected,
          chain_stats: { ...empty, funded_txo_sum: value, tx_count: 1 },
          mempool_stats: empty,
        },
        ['/address/' + expected + '/utxo']: [
          { txid: 'a'.repeat(64), vout: 0, value, status },
        ],
      };
      vi.stubGlobal('fetch', async (url: string) =>
        Response.json(responses[new URL(url).pathname]),
      );
    }

    function expectReserved(id: string) {
      const db = new DatabaseSync(path, { readOnly: true });
      try {
        expect(db.prepare('SELECT request_id FROM reserved_inputs').all()).toEqual([{ request_id: id }]);
      } finally {
        db.close();
      }
    }

    async function expectBlocked(url: string) {
      await prepare('admin', url + '/broadcast').set('X-Bitcoin-Network', 'testnet').expect(409);
      expect(broadcastSpy).not.toHaveBeenCalled();
    }

    function expectPending() {
      const db = new DatabaseSync(path, { readOnly: true });
      try {
        expect(db.prepare('SELECT status FROM transfer_requests').get()).toEqual({
          status: 'pending',
        });
        expect(db.prepare('SELECT * FROM transfer_plans').all()).toEqual([]);
        expect(db.prepare('SELECT * FROM reserved_inputs').all()).toEqual([]);
        expect(db.prepare('SELECT * FROM wallet_addresses WHERE chain=1').all()).toEqual([]);
      } finally {
        db.close();
      }
    }

    const read = (url: string, role: string) =>
      request(app.getHttpServer())
        .get(url)
        .set('X-API-Key', 'test-api-key')
        .set('Authorization', 'Bearer ' + role);

    it('承認受付失敗・応答消失後も同じ案で再試行し、並行受付で状態を二重更新しない', async () => {
      const url = base + '/' + requestId;
      const submit = (role = 'admin', network = 'testnet') =>
        prepare(role, url + '/submit').set('X-Bitcoin-Network', network);
      await submit('reader').expect(403);
      await submit('admin', 'mainnet').expect(409);
      await submit().expect(409);
      fund(20000);
      const { body: plan } = await prepare().set('X-Bitcoin-Network', 'testnet').expect(200);
      vi.stubEnv('APPROVAL_API_ORIGIN', 'http://approval.invalid');
      vi.stubEnv('APPROVAL_WALLET_TOKEN', 'test-wallet');
      const send = vi.fn(async (_url: string, init: RequestInit & { body: string }) => {
        const target = JSON.parse(init.body);
        await new Promise((resolve) => setTimeout(resolve, 15));
        return Response.json({ ...target, status: 'pending', decisions: [] });
      });
      vi.stubGlobal('fetch', send);
      await submit().expect(503);
      expect(send).not.toHaveBeenCalled();
      vi.stubEnv('APPROVAL_API_ORIGIN', 'https://approval.invalid');
      send.mockRejectedValueOnce(new Error('response lost'));
      await submit().expect(503);
      send.mockImplementationOnce(async (_, init) =>
        Response.json({...JSON.parse(init.body), amount_sats: 1, status: 'pending', decisions: []}),
      );
      await submit().expect(409);
      expect((await read(url, 'admin')).body.status).toBe('prepared');
      const responses = await Promise.all([submit().expect(200), submit().expect(200)]);
      expect(responses[0].body).toMatchObject({ status: 'awaiting_approval', plan });
      expect(responses[1].body).toEqual(responses[0].body);
      const count = send.mock.calls.length;
      await submit().expect(200, responses[0].body);
      expect(send).toHaveBeenCalledTimes(count);
      for (const [endpoint, init] of send.mock.calls) {
        expect(endpoint).toBe('https://approval.invalid/internal/approvals');
        expect(init.redirect).toBe('error');
        expect(init.headers).toMatchObject({ Authorization: 'Bearer test-wallet' });
        expect(JSON.parse(init.body)).toMatchObject({request_id:requestId, plan});
        expect(init.body).toBe(send.mock.calls[0][1].body);
      }
    });

    it.each(['approved', 'rejected'])('承認照合後のみ %s に同期し、却下時だけ予約を解放する', async (status) => {
      const url = base + '/' + requestId;
      const sync = (role = 'admin', network = 'testnet') =>
        prepare(role, url + '/sync').set('X-Bitcoin-Network', network);
      await sync('reader').expect(403);
      await sync('admin', 'mainnet').expect(409);
      await sync().expect(409);
      fund(20000);
      const { body: plan } = await prepare().set('X-Bitcoin-Network', 'testnet').expect(200);
      vi.stubEnv('APPROVAL_API_ORIGIN', 'https://approval.invalid');
      vi.stubEnv('APPROVAL_WALLET_TOKEN', 'test-wallet');
      let target: Record<string, unknown> = {};
      vi.stubGlobal('fetch', async (_: string, init: RequestInit & { body: string }) => {
        target = JSON.parse(init.body);
        return Response.json({ ...target, status: 'pending', decisions: [] });
      });
      await prepare('admin', url + '/submit').set('X-Bitcoin-Network', 'testnet').expect(200);
      const first = { username: 'one', decision: 'approve', decided_at: new Date().toISOString() };
      const second = { ...first, username: 'two' };
      const get = vi.fn(async (_url: string, _init: RequestInit) =>
        Response.json({ ...target, status: 'pending', decisions: [first] }),
      );
      vi.stubGlobal('fetch', get);
      get.mockRejectedValueOnce(new Error('offline'));
      await sync().expect(503);
      for (const invalid of [
        { plan: { ...plan, psbt: 'changed' } },
        { decisions: [first] },
        { decisions: [first, first] },
        { decisions: [first, { ...second, username: 'admin' }] },
        { decisions: [first, { ...second, decided_at: 'invalid' }] },
        { status: 'rejected', decisions: [first] },
        { status: 'rejected', decisions: [{ ...first, decision: 'reject' }, second] },
      ]) {
        get.mockResolvedValueOnce(Response.json({
          ...target, status: 'approved', decisions: [first, second], ...invalid,
        }));
        await sync().expect(409);
      }
      expect((await sync().expect(200)).body.status).toBe('awaiting_approval');
      const decisions = status === 'approved' ? [first, second] : [{ ...first, decision: 'reject' }];
      get.mockImplementation(async () => Response.json({ ...target, status, decisions }));
      const results = await Promise.all([sync().expect(200), sync().expect(200)]);
      for (const result of results) expect(result.body.status).toBe(status);
      if (status === 'rejected') {
        await prepare('admin', url + '/sign').set('X-Bitcoin-Network', 'testnet').expect(409);
        await expectBlocked(url);
        await read(url, 'reader').expect(200, results[0].body);
      }
      const count = get.mock.calls.length;
      await sync().expect(200, results[0].body);
      expect(get).toHaveBeenCalledTimes(count);
      expect(get).toHaveBeenCalledWith(
        'https://approval.invalid/internal/approvals/' + requestId + '/' + plan.id,
        expect.objectContaining({
          method: 'GET', redirect: 'error',
          headers: expect.objectContaining({ Authorization: 'Bearer test-wallet' }),
        }),
      );
      const db = new DatabaseSync(path, { readOnly: true });
      try {
        expect(db.prepare('SELECT * FROM reserved_inputs').all()).toHaveLength(
          status === 'approved' ? 1 : 0,
        );
      } finally {
        db.close();
      }
    });

    it('同じUTXOを取り合う申請は再試行しても一方だけが予約を保持する', async () => {
      fund(10400);
      const { body: other } = await prepare('admin', base)
        .set('X-Bitcoin-Network', 'testnet')
        .send({ destination: multisigAddress(a, b, 0, 1), amount_sats: 10000, fee_rate_sat_vb: 2 })
        .expect(201);
      const create = (id: string) =>
        prepare('admin', base + '/' + id + '/prepare').set('X-Bitcoin-Network', 'testnet');
      const ids = [requestId, other.id];
      const results = await Promise.all(ids.map(create));
      expect(results.map((r) => r.status).sort((x, y) => x - y)).toEqual([200, 409]);
      const winner = results.findIndex((r) => r.status === 200);
      const loser = ids[1 - winner];
      await create(ids[winner]).expect(200, results[winner].body);
      await create(loser).expect(409);
      await expectBlocked(base + '/' + loser);
      expect((await read(base + '/' + loser, 'reader')).body).toMatchObject({
        status: 'pending', plan: null, txid: null,
      });
      expectReserved(ids[winner]);
    });

    async function approvedTransfer() {
      const url = base + '/' + requestId;
      const sign = (role = 'admin', network = 'testnet') =>
        prepare(role, url + '/sign').set('X-Bitcoin-Network', network);
      await sign('reader').expect(403);
      await sign('admin', 'mainnet').expect(409);
      await sign().expect(409);
      fund(20000);
      const { body: plan } = await prepare().set('X-Bitcoin-Network', 'testnet').expect(200);
      vi.stubEnv('APPROVAL_API_ORIGIN', 'https://approval.invalid');
      vi.stubEnv('APPROVAL_WALLET_TOKEN', 'test-wallet');
      let target: Record<string, unknown> = {};
      const decisions = ['one', 'two'].map((username) => ({
        username, decision: 'approve', decided_at: new Date().toISOString(),
      }));

      // fixture(1), fixture(2) の 0/0、20,000 sat の単一入力に対する固定署名。
      const signedA = {
        request_id: requestId, plan_id: plan.id, signer_id: a.id,
        signatures: [{
          input_index: 0,
          public_key: '02245dd8963d28991e66137afbb42ae75376314c61d278e50e1994d6518ea9e998',
          signature: '3045022100c0ef736d0cb23138c9093cdc11a217399cf6931bac2065185f112fce87c3ee600220061b2db1655eee7d113332bbed8b7861c6897934461cfc64bc8a4d5f456d75cb01',
        }],
      };
      const signedB = {
        request_id: requestId, plan_id: plan.id, signer_id: b.id,
        signatures: [{
          input_index: 0,
          public_key: '02d5ff1d4aa86563dfcf335214c9ad4b0028e73652dd5bf3e86066f45e8e870cba',
          signature: '3045022100b594db67cd48293fe3762c4db310cbc7785fbac9d51d072f265361759871153802202fa917ee94bca7423587d5c0fe18ddf0a483096c0f70e1dd6b2507508222333801',
        }],
      };
      const approve = vi.fn(() => Response.json({ ...target, status: 'approved', decisions }));
      const signerA = vi.fn(() => Response.json(signedA));
      const signerB = vi.fn(() => Response.json(signedB));
      vi.stubGlobal('fetch', async (req: Request | string, init?: RequestInit) => {
        if (typeof req === 'string') {
          if (typeof init?.body === 'string') {
            target = JSON.parse(init.body);
            return Response.json({ ...target, status: 'pending', decisions: [] });
          }
          return approve();
        }
        expect(req.method).toBe('POST');
        expect(req.headers.get('authorization')).toContain('/execute-api/aws4_request');
        expect(await req.json()).toEqual({ target, signers: { A: a, B: b } });
        await new Promise((resolve) => setTimeout(resolve, 30));
        if (req.url === 'https://a.invalid/dev/wallet/sign') return signerA();
        expect(req.url).toBe('https://b.invalid/dev/wallet/sign');
        return signerB();
      });
      await prepare('admin', url + '/submit').set('X-Bitcoin-Network', 'testnet').expect(200);
      await sign().expect(409);
      await prepare('admin', url + '/sync').set('X-Bitcoin-Network', 'testnet').expect(200);
      return { url, sign, plan, approve, target, signedA, signedB, signerA, signerB };
    }

    it('承認後に申請額が変わると再試行しても署名も送信も行わない', async () => {
      const { url, sign, signerA, signerB } = await approvedTransfer();
      const db = new DatabaseSync(path);
      try {
        db.prepare('UPDATE transfer_requests SET amount_sats=amount_sats+1 WHERE id=?').run(requestId);
      } finally {
        db.close();
      }
      await sign().expect(409);
      await sign().expect(409);
      await expectBlocked(url);
      expect(signerA).not.toHaveBeenCalled();
      expect(signerB).not.toHaveBeenCalled();
      expect((await read(url, 'reader')).body).toMatchObject({
        status: 'approved', signatures: { A: 'pending', B: 'pending' }, txid: null,
      });
      expectReserved(requestId);
    });

    it('承認再照合後に不足分だけ署名を取得し、重複・誤署名・並行操作を処理する', async () => {
      const { url, sign, plan, approve, target, signedA, signedB, signerA, signerB } =
        await approvedTransfer();
      approve.mockReturnValueOnce(new Response(null, { status: 503 }));
      await sign().expect(503);
      approve.mockReturnValueOnce(Response.json({ ...target, status: 'pending', decisions: [] }));
      await sign().expect(409);
      expect(signerA).not.toHaveBeenCalled();
      expect(signerB).not.toHaveBeenCalled();

      signerB.mockReturnValueOnce(new Response(null, { status: 503 }));
      await sign().expect(503);
      const partial = (await read(url, 'reader').expect(200)).body;
      expect(partial).toMatchObject({ status: 'signing', signatures: { A: 'signed', B: 'failed' } });
      await expectBlocked(url);
      expectReserved(requestId);
      expect(JSON.stringify(partial)).not.toContain(signedA.signatures[0].signature);
      signerB.mockReturnValueOnce(Response.json(signedA));
      await sign().expect(503);
      signerB.mockReturnValueOnce(Response.json({ ...signedB, plan_id: 'wrong' }));
      await sign().expect(503);
      expect((await read(base, 'reader')).body[0].signatures).toEqual(partial.signatures);

      const fault = new DatabaseSync(path);
      try {
        fault.exec(`CREATE TRIGGER fail_finalize BEFORE INSERT ON transfer_transactions
                    BEGIN SELECT RAISE(ABORT, 'save failed'); END;`);
        await Promise.all([sign().expect(500), sign().expect(500)]);
        expect((await read(url, 'reader')).body).toMatchObject({
          status: 'signing', txid: null, signatures: { A: 'signed', B: 'signed' },
        });
        expect(fault.prepare('SELECT * FROM transfer_transactions').all()).toEqual([]);
        fault.exec('DROP TRIGGER fail_finalize');
        const replace = fault.prepare("UPDATE transfer_signatures SET response=? WHERE slot='B'");
        replace.run(JSON.stringify({ ...signedB, signatures: signedA.signatures }));
        await sign().expect(409);
        expect((await read(url, 'reader')).body.status).toBe('signing');
        replace.run(JSON.stringify(signedB));
      } finally {
        fault.close();
      }
      const results = await Promise.all([sign().expect(200), sign().expect(200)]);
      const beforeRetry = approve.mock.calls.length;
      await sign().expect(200, results[0].body);
      expect(approve).toHaveBeenCalledTimes(beforeRetry);
      for (const result of results) {
        expect(result.body).toMatchObject({
          status: 'signed', txid: expect.stringMatching(/^[a-f0-9]{64}$/),
          broadcast_at: null, confirmations: 0, plan,
          signatures: { A: 'signed', B: 'signed' },
        });
        expect(result.body).not.toHaveProperty('raw_tx');
        expect(result.text).not.toContain(signedB.signatures[0].signature);
      }
      expect(signerA).toHaveBeenCalledTimes(1);
      expect(signerB).toHaveBeenCalledTimes(4);
      const db = new DatabaseSync(path, { readOnly: true });
      try {
        const transaction = db.prepare('SELECT * FROM transfer_transactions').all();
        expect(transaction).toEqual([{
          plan_id: plan.id, txid: results[0].body.txid, raw_tx: expect.stringMatching(/^[0-9a-f]+$/),
          broadcast_at: null, confirmations: 0,
        }]);
        const list = await read(base, 'reader').expect(200);
        expect(list.body[0].txid).toBe(results[0].body.txid);
        expect(list.body[0]).not.toHaveProperty('raw_tx');
        const rows = db.prepare('SELECT response FROM transfer_signatures WHERE plan_id=? ORDER BY slot').all(plan.id);
        expect(rows.map((row) => JSON.parse(String(row.response)))).toEqual([signedA, signedB]);
      } finally {
        db.close();
      }
    });

    it.each(['broadcast', 'broadcast_unknown', 'failed'])(
      '確定取引だけを一度送信し、結果が %s でも入力を保持する',
      async (expectedStatus) => {
        const { url, sign, approve, target, signedB } = await approvedTransfer();
        const broadcast = (role = 'admin', network = 'testnet') =>
          prepare(role, url + '/broadcast').set('X-Bitcoin-Network', network);
        await broadcast().expect(409);
        const { body: signed } = await sign().expect(200);
        const send = vi.fn(async () => {
          await new Promise((resolve) => setTimeout(resolve, 20));
          if (expectedStatus === 'broadcast_unknown') throw new Error('response lost');
          if (expectedStatus === 'failed') return new Response('TX decode failed', { status: 400 });
          return new Response(signed.txid);
        });
        const db = new DatabaseSync(path);
        try {
          const stored = db.prepare('SELECT raw_tx FROM transfer_transactions').get();
          vi.stubGlobal('fetch', async (endpoint: string, init: RequestInit) => {
            if (endpoint.startsWith('https://approval.invalid/')) return approve();
            if (endpoint === 'https://explorer.invalid/tx/' + signed.txid && init.method !== 'POST')
              return Response.json({ txid: signed.txid, status: { confirmed: false } });
            expect(endpoint).toBe('https://explorer.invalid/tx');
            expect(init.method).toBe('POST');
            expect(init.body).toBe(stored?.raw_tx);
            return send();
          });
          if (expectedStatus === 'broadcast') {
            await broadcast('reader').expect(403);
            await broadcast('admin', 'mainnet').expect(409);
            await broadcast().send({ raw_tx: '00' }).expect(400);
            approve.mockReturnValueOnce(Response.json({ ...target, status: 'pending', decisions: [] }));
            await broadcast().expect(409);
            vi.stubEnv('TESTNET_ESPLORA_URL', undefined);
            await broadcast().expect(503);
            vi.stubEnv('TESTNET_ESPLORA_URL', 'https://explorer.invalid');
            const replace = db.prepare("UPDATE transfer_signatures SET response=? WHERE slot='B'");
            replace.run(null);
            await broadcast().expect(409);
            replace.run(JSON.stringify(signedB));
            db.exec("UPDATE transfer_transactions SET raw_tx='00'");
            await broadcast().expect(409);
            db.prepare('UPDATE transfer_transactions SET raw_tx=?').run(stored!.raw_tx);
            db.prepare('UPDATE transfer_transactions SET txid=?').run('f'.repeat(64));
            await broadcast().expect(409);
            db.prepare('UPDATE transfer_transactions SET txid=?').run(signed.txid);
            expect(send).not.toHaveBeenCalled();
          }
          const responses = await Promise.all([broadcast(), broadcast()]);
          expect(responses.map((r) => r.status).sort((x, y) => x - y)).toEqual([200, 409]);
          const result = responses.find((r) => r.status === 200)!;
          expect(result.body).toMatchObject({
            status: expectedStatus, txid: signed.txid, confirmations: 0,
            broadcast_at: expectedStatus === 'broadcast' ? expect.any(String) : null,
          });
          expect(result.body).not.toHaveProperty('raw_tx');
          await read(url, 'reader').expect(200, result.body);
          await broadcast().expect(409);
          expect(send).toHaveBeenCalledTimes(1);
          expect(db.prepare('SELECT * FROM reserved_inputs').all()).toHaveLength(1);
        } finally {
          db.close();
        }
        if (expectedStatus === 'broadcast_unknown') {
          await app.close();
          await startApp();
          expect((await read(url, 'reader')).body).toMatchObject({
            status: 'broadcast_unknown', txid: signed.txid, broadcast_at: null,
          });
          await broadcast().expect(409);
          const result = await prepare('admin', url + '/refresh').set('X-Bitcoin-Network', 'testnet').expect(200);
          expect(result.body).toMatchObject({ status: 'broadcast', txid: signed.txid });
          await broadcast().expect(409);
          expect(broadcastSpy).toHaveBeenCalledTimes(1);
          expectReserved(requestId);
        }
      },
    );

    it.each(['broadcasting', 'broadcast_unknown'])(
      '%s から復帰し、照会障害や未検出でも再送せず受理を確認する',
      async (state) => {
        const { url, sign } = await approvedTransfer();
        const refresh = (role = 'admin', network = 'testnet') =>
          prepare(role, url + '/refresh').set('X-Bitcoin-Network', network);
        const { body: signed } = await sign().expect(200);
        await refresh().expect(409);
        const db = new DatabaseSync(path);
        try {
          // 送信直後に停止した接続が残した状態を再現する。
          db.prepare('UPDATE transfer_requests SET status=? WHERE id=?').run(state, requestId);
          const lookup = vi.fn(async () =>
            Response.json({ txid: signed.txid, status: { confirmed: false } }),
          );
          vi.stubGlobal('fetch', lookup);
          await refresh('reader').expect(403);
          await refresh('admin', 'mainnet').expect(409);
          await refresh().send({ txid: 'wrong' }).expect(400);
          expect(lookup).not.toHaveBeenCalled();
          lookup.mockResolvedValueOnce(new Response(null, { status: 503 }));
          await refresh().expect(503);
          lookup.mockResolvedValueOnce(new Response(null, { status: 404 }));
          lookup.mockResolvedValueOnce(Response.json({ spent: false }));
          expect((await refresh().expect(200)).body).toMatchObject({
            status: state, txid: signed.txid, broadcast_at: null,
          });
          await prepare('admin', url + '/broadcast').set('X-Bitcoin-Network', 'testnet').expect(409);
          const { body } = await refresh().expect(200);
          expect(body).toMatchObject({
            status: 'broadcast', txid: signed.txid, broadcast_at: expect.any(String),
          });
          await refresh().expect(200, body);
          for (const call of lookup.mock.calls) {
            expect(call).toEqual([
              expect.stringMatching(new RegExp(
                '^https://explorer[.]invalid/tx/(' + signed.txid + '|' + signed.plan.inputs[0].txid + '/outspend/0)$',
              )),
              expect.not.objectContaining({ method: 'POST' }),
            ]);
          }
          expect(db.prepare('SELECT * FROM reserved_inputs').all()).toHaveLength(1);
        } finally {
          db.close();
        }
      },
    );

    it.each(['accepted', 'unknown'])(
      '送信応答 %s より先に照会が成功しても送信日時を上書きしない',
      async (outcome) => {
        const { url, sign, approve } = await approvedTransfer();
        const { body: signed } = await sign().expect(200);
        let started!: () => void;
        let finish!: () => void;
        const sending = new Promise<void>((resolve) => { started = resolve; });
        const responseReady = new Promise<void>((resolve) => { finish = resolve; });
        vi.stubGlobal('fetch', async (endpoint: string, init: RequestInit) => {
          if (endpoint.startsWith('https://approval.invalid/')) return approve();
          if (init.method === 'POST') {
            started();
            await responseReady;
            if (outcome === 'unknown') throw new Error('response lost');
            return new Response(signed.txid);
          }
          return Response.json({ txid: signed.txid, status: { confirmed: false } });
        });
        const post = (operation: string) =>
          prepare('admin', url + '/' + operation).set('X-Bitcoin-Network', 'testnet');
        const broadcast = post('broadcast').expect(200).then((result) => result.body);
        await sending;
        const { body } = await Promise.resolve(post('refresh').expect(200)).finally(finish);
        expect(body.status).toBe('broadcast');
        expect(await broadcast).toEqual(body);
      },
    );

    it.each(['broadcasting', 'broadcast_unknown'])(
      '%s から承認数と再編成を追跡し、別の取引による使用確定時だけ失敗にする',
      async (state) => {
        const { url, sign } = await approvedTransfer();
        const { body: signed } = await sign().expect(200);
        const { txid } = signed;
        const refresh = () => prepare('admin', url + '/refresh').set('X-Bitcoin-Network', 'testnet');
        const db = new DatabaseSync(path);
        try {
          db.prepare('UPDATE transfer_requests SET status=? WHERE id=?').run(state, requestId);
          const mined = () => Response.json({ txid, status: { confirmed: true, block_height: 100 } });
          const lookup = vi.fn(async () => mined());
          const tip = vi.fn(() => Response.json(100));
          vi.stubGlobal('fetch', async (endpoint: string) =>
            endpoint.endsWith('/blocks/tip/height') ? tip() : lookup(),
          );
          const { body: confirmed } = await refresh().expect(200);
          expect(confirmed).toMatchObject({
            status: 'confirmed', confirmations: 1, broadcast_at: expect.any(String),
          });
          tip.mockReturnValueOnce(Response.json(102));
          expect((await refresh().expect(200)).body.confirmations).toBe(3);

          // 古い照会の未承認応答が後着しても、新しい確定結果を維持する。
          let started!: () => void;
          let release!: () => void;
          const waiting = new Promise<void>((resolve) => { started = resolve; });
          const ready = new Promise<void>((resolve) => { release = resolve; });
          lookup.mockImplementationOnce(async () => {
            started();
            await ready;
            return Response.json({ txid, status: { confirmed: false } });
          });
          const previous = refresh().expect(200).then((response) => response.body);
          await waiting;
          tip.mockReturnValueOnce(Response.json(103));
          const latest = await Promise.resolve(refresh().expect(200)).finally(release);
          expect(latest.body.confirmations).toBe(4);
          expect(await previous).toEqual(latest.body);

          for (const invalid of [99, 101.5, '102']) {
            tip.mockReturnValueOnce(Response.json(invalid));
            await refresh().expect(503);
            await read(url, 'reader').expect(200, latest.body);
          }
          // 後発の照会が失敗しただけなら、先発の正常な再編成結果を反映する。
          const inFlight = new Promise<void>((resolve) => { started = resolve; });
          const resume = new Promise<void>((resolve) => { release = resolve; });
          lookup.mockImplementationOnce(async () => {
            started();
            await resume;
            return Response.json({ txid, status: { confirmed: false } });
          });
          const unconfirmed = refresh().expect(200).then((response) => response.body);
          await inFlight;
          lookup.mockResolvedValueOnce(new Response(null, { status: 503 }));
          await Promise.resolve(refresh().expect(503)).finally(release);
          expect(await unconfirmed).toMatchObject({
            status: 'broadcast', confirmations: 0, broadcast_at: confirmed.broadcast_at,
          });
          await refresh().expect(200, confirmed);
          const missing = () => new Response(null, { status: 404 });
          lookup.mockResolvedValueOnce(missing()).mockResolvedValueOnce(Response.json({
            spent: true, txid: 'b'.repeat(64), status: { confirmed: false },
          }));
          await refresh().expect(200, confirmed);
          lookup.mockResolvedValueOnce(missing()).mockResolvedValueOnce(Response.json({
            spent: true, txid: 'b'.repeat(64), status: { confirmed: true, block_height: 101 },
          }));
          const failed = await refresh().expect(200);
          expect(failed.body).toMatchObject({
            status: 'failed', confirmations: 0, txid, broadcast_at: confirmed.broadcast_at,
          });
          expect(db.prepare('SELECT * FROM reserved_inputs').all()).toHaveLength(1);
          await refresh().expect(409);
        } finally {
          db.close();
        }
      },
    );

    it('管理者と閲覧者が作成前後の申請詳細と一覧を確認できる', async () => {
      const url = base + '/' + requestId;
      for (const role of ['admin', 'reader']) {
        const { body } = await read(url, role)
          .expect('Cache-Control', 'no-store')
          .expect(200);
        expect(body).toMatchObject({
          id: requestId,
          amount_sats: 10000,
          requested_by: 'admin',
          status: 'pending',
          network: 'testnet',
          plan: null,
        });
      }
      fund(20000);
      const { body: plan } = await prepare()
        .set('X-Bitcoin-Network', 'testnet')
        .expect(200);
      for (const role of ['admin', 'reader']) {
        const { body: list } = await read(base, role).expect(200);
        expect(list).toMatchObject([{ id: requestId, status: 'prepared' }]);
        await read(url, role).expect(200, { ...list[0], network: 'testnet', plan });
      }
    });

    it('未認証、権限不足、別ウォレットや存在しない申請の照会を拒否する', async () => {
      const url = base + '/' + requestId;
      await request(app.getHttpServer())
        .get(url)
        .set('X-API-Key', 'test-api-key')
        .expect(401);
      await read(url, 'other').expect(403);
      await read('/wallets/other/transfer-requests/' + requestId, 'reader').expect(404);
      await read(base + '/missing', 'admin').expect(404);
    });

    it('管理者、対象ウォレット、ネットワークを照合する', async () => {
      await prepare('reader').set('X-Bitcoin-Network', 'testnet').expect(403);
      await prepare().expect(409);
      await prepare().set('X-Bitcoin-Network', 'mainnet').expect(409);
      await prepare('admin', '/wallets/other/transfer-requests/' + requestId + '/prepare')
        .set('X-Bitcoin-Network', 'testnet')
        .expect(404);
      expectPending();
    });

    it('照会障害や残高不足では申請を変更しない', async () => {
      vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
      await prepare().set('X-Bitcoin-Network', 'testnet').expect(503);
      expectPending();
      fund(10000);
      await prepare().set('X-Bitcoin-Network', 'testnet').expect(409);
      expectPending();
    });

    it('予約の保存失敗時は送金案と採番も取り消す', async () => {
      fund(20000);
      const db = new DatabaseSync(path);
      db.exec(`CREATE TRIGGER fail_reservation BEFORE INSERT ON reserved_inputs
               BEGIN SELECT RAISE(ABORT, 'reservation failed'); END;`);
      db.close();
      await prepare().set('X-Bitcoin-Network', 'testnet').expect(500);
      expectPending();
    });

    it('保存した未署名PSBTと同じ案を再試行時にも返す', async () => {
      fund(20000);
      const { body: plan } = await prepare()
        .set('X-Bitcoin-Network', 'testnet')
        .expect('Cache-Control', 'no-store')
        .expect(200);
      expect(plan).toMatchObject({
        id: expect.any(String),
        network: 'testnet',
        inputs: [{ txid: 'a'.repeat(64), vout: 0, value_sats: 20000 }],
        change: { address: multisigAddress(a, b, 1, 0), address_index: 0 },
        psbt: expect.stringMatching(/^cHNidP/),
      });
      expect(plan.fee_sats + plan.change.value_sats).toBe(10000);
      vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
      await prepare().set('X-Bitcoin-Network', 'testnet').expect(200, plan);
      const db = new DatabaseSync(path, { readOnly: true });
      try {
        expect(db.prepare('SELECT status FROM transfer_requests').get()).toEqual({
          status: 'prepared',
        });
        expect(db.prepare('SELECT request_id FROM reserved_inputs').all()).toEqual([
          { request_id: requestId },
        ]);
        expect(db.prepare('SELECT * FROM wallet_addresses WHERE chain=1').all()).toHaveLength(1);
      } finally {
        db.close();
      }
    });
  });

  it('matches the fixed address in either order and separates change', () => {
    expect(multisigAddress(b, a, 0, 0)).toBe(expected);
    expect(multisigAddress(a, b, 1, 0)).not.toBe(expected);
  });

  it('registers exactly once and reads saved public fields without contacting signers', async () => {
    const results = await Promise.all([post(), post()]);
    expect(results.map((r) => r.status).sort((x, y) => x - y)).toEqual([
      200, 201,
    ]);
    const wallet = results[0].body;
    expect(wallet).toEqual({
      id: expect.any(String),
      network: 'testnet',
      threshold: 2,
      signer_count: 2,
      first_receive_address: expected,
    });
    expect(results[1].body).toEqual(wallet);
    second = { ...b, ...fixture(3).keyInfo };
    await post().expect(409);
    expect(calls).toBe(6);
    await request
      .agent(app.getHttpServer())
      .set('X-API-Key', 'test-api-key')
      .get('/wallets/' + wallet.id)
      .set('Authorization', 'Bearer reader')
      .expect(200, wallet);
    expect(calls).toBe(6);
  });

  it('lists only the verified wallet without contacting signers', async () => {
    const list = (token = 'reader') =>
      request
        .agent(app.getHttpServer())
        .set('X-API-Key', 'test-api-key')
        .get('/wallets')
        .set('Authorization', 'Bearer ' + token);
    await list('invalid').expect(401);
    await list('other').expect(403);
    await list().expect(200, []);
    const { body } = await post().expect(201);
    await list().expect(200, [body]);
    await list('admin').expect(200, [body]);
    vi.stubEnv('SIGNER_A_ID', 'changed');
    await list().expect(409);
    expect(calls).toBe(2);
  });

  it('rejects missing or insufficient permissions', async () => {
    await request
      .agent(app.getHttpServer())
      .set('X-API-Key', 'test-api-key')
      .post('/wallets')
      .set('Authorization', 'Bearer reader')
      .expect(403);
    await request
      .agent(app.getHttpServer())
      .set('X-API-Key', 'test-api-key')
      .get('/wallets/x')
      .expect(401);
    await request
      .agent(app.getHttpServer())
      .set('X-API-Key', 'test-api-key')
      .get('/wallets/x')
      .set('Authorization', 'Bearer reader')
      .expect(404);
    expect(calls).toBe(0);
  });

  it('requires a trusted key even on first registration', async () => {
    vi.stubEnv('SIGNER_B_TPUB', undefined);
    await post().expect(503);
    vi.stubEnv('SIGNER_B_TPUB', b.account_extended_public_key);
    second = {
      ...b,
      account_extended_public_key:
        fixture(3).keyInfo.account_extended_public_key,
    };
    await post().expect(409);
    second = b;
    await post().expect(201);
  });

  it('refuses inconsistent stored addresses and keys without calling signers', async () => {
    dbDir = mkdtempSync(join(tmpdir(), 'sig-wallet-'));
    const path = join(dbDir, 'wallet.sqlite');
    vi.stubEnv('WALLET_DB_PATH', path);
    const { body } = await post().expect(201);
    const read = () =>
      request
        .agent(app.getHttpServer())
        .set('X-API-Key', 'test-api-key')
        .get('/wallets/' + body.id)
        .set('Authorization', 'Bearer reader');
    const db = new DatabaseSync(path);
    try {
      db.exec("UPDATE wallet_addresses SET address='invalid'");
      await read().expect(409);
      db.prepare('UPDATE wallet_addresses SET address=?').run(expected);
      await read().expect(200);
      db.prepare(
        "UPDATE wallet_signers SET account_extended_public_key=? WHERE slot='B'",
      ).run(fixture(3).keyInfo.account_extended_public_key);
      await read().expect(409);
      expect(calls).toBe(2);
    } finally {
      db.close();
    }
  });

  it('rejects mismatched keys, unavailable and legacy signers without partial writes', async () => {
    for (const item of [
      a,
      { ...b, id: 'other' },
      { ...b, network: 'mainnet' },
      { ...b, derivation_path: 'm' },
      { ...b, account_extended_public_key: first.extendedPublicKey },
      { ...b, account_extended_public_key: a.account_extended_public_key },
    ]) {
      second = item;
      await post().expect(409);
    }
    second = b;
    status = 404;
    expect((await post().expect(409)).body.code).toBe('SIGNER_NOT_INITIALIZED');
    status = 409;
    expect((await post().expect(409)).body).not.toHaveProperty('code');
    for (status of [403, 500]) {
      expect((await post().expect(503)).body.code).toBe('SIGNER_UNAVAILABLE');
    }
    status = 200;
    await post().expect(201);
  });
});
