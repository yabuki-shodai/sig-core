import { CognitoClient } from '../src/clients/cognito-client.js';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import type { INestApplication } from '@nestjs/common';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { testnetAddress } from 'bitcoin';
import { deriveWalletKeys } from '../../signer-server/src/blockchain/bitcoin/keys.js';
import { AppModule } from '../src/app.module.js';

function fixture(n: number) {
  return deriveWalletKeys(Buffer.alloc(32, n), 'testnet');
}
const first = fixture(1);
const a = { id: 'signer-a', ...first.keyInfo };
const b = { id: 'signer-b', ...fixture(2).keyInfo };
// Independent BIP32 derivation with Node ECDH, checked with bitcoinjs-lib p2ms + p2wsh.
const expected =
  'tb1q6pwz3zlj3gx57yxqufuvxg277ftw8qenplzh6cvt6kscsxk6vp9sxlt4gt';

describe('testnet wallet registration', () => {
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

  beforeEach(async () => {
    second = b;
    calls = 0;
    status = 200;
    for (const [name, value] of Object.entries({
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
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });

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

  it('restricts activity to wallet roles and queries the verified address', async () => {
    const { body: wallet } = await post().expect(201);
    const activity = (role: string) =>
      request(app.getHttpServer())
        .get('/wallets/' + wallet.id + '/activity')
        .set('X-API-Key', 'test-api-key')
        .set('Authorization', 'Bearer ' + role);
    await activity('other').expect(403);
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
    const result = await activity('reader')
      .expect(200)
      .expect('Cache-Control', 'no-store');
    expect(result.body).toMatchObject({
      address: expected,
      total_sats: 0,
      utxos: [],
      transactions: [],
    });
  });

  it('matches the fixed address in either order and separates change', () => {
    expect(testnetAddress(b, a, 0, 0)).toBe(expected);
    expect(testnetAddress(a, b, 1, 0)).not.toBe(expected);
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
    for (status of [404, 409, 500])
      await post().expect(status === 500 ? 503 : 409);
    status = 200;
    await post().expect(201);
  });
});
