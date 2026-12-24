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
    vi.stubEnv('COGNITO_USER_POOL_ID', 'ap-northeast-1_test');
    vi.stubEnv('COGNITO_CLIENT_ID', 'test');
    vi.stubEnv('APPROVAL_WALLET_TOKEN', 'wallet-token');
    vi.stubEnv('APPROVAL_SIGNER_A_TOKEN', 'a-token');
    vi.stubEnv('APPROVAL_SIGNER_B_TOKEN', 'b-token');
    verify.mockImplementation(async (token: string) => {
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

  afterEach(async () => {
    vi.unstubAllEnvs();
    await app.close();
  });
});
