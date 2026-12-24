import { Test, TestingModule } from '@nestjs/testing';
import { Controller, Get, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

import { Services } from '../src/auth/auth.guard.js';

const verify = vi.hoisted(() => vi.fn());
vi.mock('aws-jwt-verify', () => ({
  CognitoJwtVerifier: { create: vi.fn(() => ({ verify })) },
}));

@Controller('internal')
class TestController {
  @Services('wallet')
  @Get('submit')
  submit() {
    return 'ok';
  }

  @Services('signer-a', 'signer-b')
  @Get('read')
  read() {
    return 'ok';
  }
}

const approver = {
  username: 'alice',
  'cognito:groups': ['approver'],
  exp: Math.floor(Date.now() / 1000) + 3600,
};

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    vi.stubEnv('APPROVAL_DB_PATH', ':memory:');
    vi.stubEnv('BITCOIN_NETWORK', 'testnet');
    vi.stubEnv('COGNITO_USER_POOL_ID', 'ap-northeast-1_test');
    vi.stubEnv('COGNITO_CLIENT_ID', 'test');
    vi.stubEnv('APPROVAL_WALLET_TOKEN', 'wallet-token');
    vi.stubEnv('APPROVAL_SIGNER_A_TOKEN', 'a-token');
    vi.stubEnv('APPROVAL_SIGNER_B_TOKEN', 'b-token');
    verify.mockImplementation(async (token: string) => {
      if (['bob', 'carol', 'dan'].includes(token))
        return { ...approver, username: token };
      if (token !== 'user-token') throw new Error('invalid token');
      return approver;
    });
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [TestController],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .auth('user-token', { type: 'bearer' })
      .expect(200)
      .expect('Hello World!');
  });

  const get = (path: string, token: string) =>
    request(app.getHttpServer()).get(path).auth(token, { type: 'bearer' });

  it('承認者のユーザー名を返す', async () => {
    await get('/session', 'user-token').expect(200, { username: 'alice' });
  });

  it('未認証・署名不正・期限切れ・サービス資格情報を拒否する', async () => {
    await request(app.getHttpServer()).get('/session').expect(401);
    await get('/session', 'invalid').expect(401);
    await get('/session', 'wallet-token').expect(401);
    verify.mockResolvedValueOnce({ ...approver, exp: 1 });
    await get('/session', 'user-token').expect(401);
  });

  it('ウォレット管理者だけでは承認できない', async () => {
    verify.mockResolvedValueOnce({
      ...approver,
      'cognito:groups': ['wallet-admin'],
    });
    await get('/session', 'user-token').expect(403);
  });

  it('内部操作ごとに呼び出し元を制限する', async () => {
    await get('/internal/submit', 'wallet-token').expect(200);
    await get('/internal/submit', 'user-token').expect(401);
    await get('/internal/read', 'wallet-token').expect(403);
    for (const token of ['a-token', 'b-token']) {
      await get('/internal/read', token).expect(200);
      await get('/internal/submit', token).expect(403);
    }
  });

  it('資格情報が未設定または重複しているサービスを拒否する', async () => {
    vi.stubEnv('APPROVAL_WALLET_TOKEN', undefined);
    await get('/internal/submit', 'wallet-token').expect(401);
    vi.stubEnv('APPROVAL_WALLET_TOKEN', 'a-token');
    await get('/internal/submit', 'a-token').expect(401);
  });

  const target = {
    request_id: 'request',
    wallet_id: 'wallet',
    requested_by: 'alice',
    destination: 'tb1qqqqsyqcyq5rqwzqfpg9scrgwpugpzysnl25zw8',
    amount_sats: 1000,
    fee_rate_sat_vb: 1,
    plan: {
      id: 'plan',
      network: 'testnet',
      inputs: [
        {
          txid: 'a'.repeat(64),
          vout: 0,
          chain: 0,
          address_index: 0,
          value_sats: 1200,
        },
      ],
      change: null,
      fee_sats: 200,
      psbt: 'cHNidP8A',
    },
  };
  const submit = (body: object, token = 'wallet-token') =>
    request(app.getHttpServer())
      .post('/internal/approvals')
      .auth(token, { type: 'bearer' })
      .send(body);
  it('本人も承認対象を閲覧でき、内部サービスのみが入力とPSBTを取得できる', async () => {
    await submit(target).expect(200);
    const full = { ...target, status: 'pending', decisions: [] };
    const view = {
      ...full,
      plan: { id: 'plan', network: 'testnet', fee_sats: 200, change: null },
    };
    const path = '/approvals/request/plan';
    await get('/approvals', 'user-token')
      .expect('Cache-Control', 'no-store')
      .expect(200, [view]);
    await get(path, 'user-token')
      .expect('Cache-Control', 'no-store')
      .expect(200, view);
    for (const token of ['wallet-token', 'a-token', 'b-token']) {
      await get('/internal' + path, token)
        .expect('Cache-Control', 'no-store')
        .expect(200, full);
      await get(path, token).expect(401);
    }
    await get('/internal' + path, 'user-token').expect(401);
    await request(app.getHttpServer()).get('/approvals').expect(401);
    verify.mockResolvedValueOnce({
      ...approver,
      'cognito:groups': ['wallet-admin'],
    });
    await get(path, 'user-token').expect(403);
  });

  it('未登録、対象外、差し替え済みの案を返さない', async () => {
    await submit(target).expect(200);
    await submit({ ...target, plan: { ...target.plan, id: 'next' } }).expect(
      200,
    );
    for (const pair of ['request/plan', 'another/next', 'request/unknown']) {
      await get('/approvals/' + pair, 'user-token').expect(404);
      await get('/internal/approvals/' + pair, 'a-token').expect(404);
    }
    const { body } = await get('/approvals', 'user-token').expect(200);
    expect(body).toHaveLength(1);
    expect(body[0].plan.id).toBe('next');
  });

  it('ウォレットのみが同一内容で再提出でき、不整合な案を拒否する', async () => {
    await submit(target, 'a-token').expect(403);
    await submit(target, 'user-token').expect(401);
    await submit({ ...target, request_id: '..' }).expect(400);
    await submit({ ...target, status: 'approved', decisions: [] }).expect(400);
    for (const plan of [
      { ...target.plan, id: '.' },
      { ...target.plan, id: 'a/b' },
      {
        ...target.plan,
        inputs: [{ ...target.plan.inputs[0], vout: 0xffffffff }],
      },
      { ...target.plan, inputs: [{ ...target.plan.inputs[0], extra: true }] },
      { ...target.plan, extra: 'unexpected' },
      { ...target.plan, fee_sats: 1 },
      {
        ...target.plan,
        change: { address: 'wrong', address_index: 0, value_sats: 330 },
      },
      {
        ...target.plan,
        inputs: [...target.plan.inputs, ...target.plan.inputs],
      },
      { ...target.plan, psbt: 'invalid' },
    ])
      await submit({ ...target, plan }).expect(400);
    const saved = { ...target, status: 'pending', decisions: [] };
    await Promise.all([
      submit(target).expect(200, saved),
      submit(target).expect(200, saved),
    ]);
    await submit({ ...target, requested_by: 'eve' }).expect(409);
  });

  describe('承認・却下', () => {
    const path = '/approvals/request/plan';
    const decide = (token: string, decision: string) =>
      request(app.getHttpServer())
        .post(path + '/decisions')
        .auth(token, { type: 'bearer' })
        .send({ decision });

    beforeEach(async () => {
      await submit(target).expect(200);
    });

    it('本人の判断、未認証、権限不足、不正な判断や判断者の指定を拒否する', async () => {
      await request(app.getHttpServer())
        .post(path + '/decisions')
        .send({ decision: 'approve' })
        .expect(401);
      await decide('wallet-token', 'approve').expect(401);
      await decide('user-token', 'approve').expect(403);
      await decide('user-token', 'reject').expect(403);
      verify.mockResolvedValueOnce({
        ...approver,
        username: 'bob',
        'cognito:groups': ['wallet-admin'],
      });
      await decide('bob', 'approve').expect(403);
      await decide('bob', 'invalid').expect(400);
      await request(app.getHttpServer())
        .post(path + '/decisions')
        .auth('bob', { type: 'bearer' })
        .send({ decision: 'approve', username: 'carol' })
        .expect(400);
      expect((await get(path, 'bob')).body.decisions).toEqual([]);
    });

    it('異なる2人の承認だけで確定し、全判断を記録する', async () => {
      const first = await decide('bob', 'approve').expect(200);
      expect(first.body.status).toBe('pending');
      expect(first.body.plan).not.toHaveProperty('psbt');
      expect(first.body.plan).not.toHaveProperty('inputs');
      await decide('bob', 'approve').expect(409);
      await decide('bob', 'reject').expect(409);
      const second = await decide('carol', 'approve').expect(200);
      expect(second.body.status).toBe('approved');
      expect(second.body.decisions).toEqual(
        ['bob', 'carol'].map((username) => ({
          username,
          decision: 'approve',
          decided_at: expect.stringMatching(/^\d{4}-.*Z$/),
        })),
      );
      await decide('dan', 'reject').expect(409);
      await get(path, 'bob').expect(200, second.body);
      await get('/approvals', 'bob').expect(200, []);
    });

    it('1人の却下で即時に確定し、その後は承認できない', async () => {
      const result = await decide('bob', 'reject').expect(200);
      expect(result.body.status).toBe('rejected');
      await decide('carol', 'approve').expect(409);
      await get(path, 'bob').expect(200, result.body);
    });

    it('差し替え前の送金案を拒否する', async () => {
      await submit({ ...target, plan: { ...target.plan, id: 'new' } }).expect(
        200,
      );
      await decide('bob', 'approve').expect(404);
      expect(
        (await get('/approvals/request/new', 'bob')).body.decisions,
      ).toEqual([]);
    });

    it('競合した承認と却下のうち先に確定した一方だけが残る', async () => {
      await decide('bob', 'approve').expect(200);
      const results = await Promise.all([
        decide('carol', 'approve'),
        decide('dan', 'reject'),
      ]);
      expect(
        results.map((result) => result.status).sort((a, b) => a - b),
      ).toEqual([200, 409]);
      const final = await get(path, 'bob').expect(200);
      expect(final.body).toEqual(
        results.find((result) => result.status === 200)?.body,
      );
      expect(final.body.decisions).toHaveLength(2);
      expect(final.body.status).toBe(
        results[0].status === 200 ? 'approved' : 'rejected',
      );
    });
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await app.close();
  });
});
