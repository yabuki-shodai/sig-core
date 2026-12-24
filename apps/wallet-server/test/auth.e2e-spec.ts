import {
  CognitoIdentityProviderClient,
  GetUserCommand,
  GlobalSignOutCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { FetchError } from 'aws-jwt-verify/error';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.ts';
import { Access } from '../src/auth/access.ts';

describe('Cognito authentication', () => {
  let app: INestApplication;
  const send = vi.fn();
  const verify = vi.fn();
  const user = {
    sub: 'sub1',
    username: 'alice',
    exp: Math.floor(Date.now() / 1000) + 900,
    'cognito:groups': ['wallet-admin'],
  };
  const authenticated = {
    AuthenticationResult: {
      AccessToken: 'access',
      IdToken: 'id',
    },
  };
  const login = () =>
    request
      .agent(app.getHttpServer())
      .set('X-API-Key', 'test-api-key')
      .post('/auth/login')
      .send({ user: 'alice', password: 'temporary' });
  const api = () =>
    request.agent(app.getHttpServer()).set('X-API-Key', 'test-api-key');
  const me = () => api().get('/auth/me').set('Authorization', 'Bearer access');
  const mfa = () =>
    api().post('/auth/mfa').send({
      user: 'alice',
      session: 'one',
      step: 'SOFTWARE_TOKEN_MFA',
      code: '012345',
    });
  beforeEach(async () => {
    send.mockReset();
    verify.mockReset().mockResolvedValue(user);
    vi.spyOn(
      CognitoIdentityProviderClient.prototype,
      'send',
    ).mockImplementation(send);
    const create = vi.spyOn(CognitoJwtVerifier, 'create').mockReturnValue({
      verify,
    } as unknown as ReturnType<typeof CognitoJwtVerifier.create>);
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    expect(create).toHaveBeenCalledWith({
      userPoolId: 'ap-northeast-1_Test',
      tokenUse: 'access',
      clientId: 'client',
    });
  });
  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  it('does not log or return unexpected exception details', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Access.prototype, 'verify').mockRejectedValueOnce(
      new Error('private'),
    );
    await me().expect(500, {
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal Server Error',
    });
    expect(log).toHaveBeenCalledExactlyOnceWith(
      '[wallet-server]',
      'GET',
      '/auth/me',
      500,
      '',
    );
  });

  it('requires the service key before Cognito or user JWT authentication', async () => {
    const server = app.getHttpServer();
    for (const path of ['login', 'mfa', 'new-password', 'logout'])
      await request(server)
        .post('/auth/' + path)
        .send({})
        .expect(401);
    await request(server)
      .post('/auth/login')
      .set('X-API-Key', 'fake-api-key')
      .send({ user: 'alice', password: 'temporary' })
      .expect(401, {
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Invalid API key',
        code: 'API_KEY_INVALID',
      });
    await request(server)
      .get('/wallets')
      .set('Authorization', 'Bearer access')
      .expect(401);
    expect(send).not.toHaveBeenCalled();
    expect(verify).not.toHaveBeenCalled();
  });

  it('completes temporary password change and TOTP enrollment before returning only the verified access token', async () => {
    send
      .mockResolvedValueOnce({
        ChallengeName: 'NEW_PASSWORD_REQUIRED',
        Session: 'one',
      })
      .mockResolvedValueOnce({ ChallengeName: 'MFA_SETUP', Session: 'two' })
      .mockResolvedValueOnce({ Session: 'three', SecretCode: 'SEED' })
      .mockResolvedValueOnce({ Status: 'SUCCESS', Session: 'four' })
      .mockResolvedValueOnce(authenticated);
    await login().expect(200, {
      user: 'alice',
      step: 'NEW_PASSWORD_REQUIRED',
      session: 'one',
    });
    expect(send.mock.calls[0][0].input).toMatchObject({
      ClientId: 'client',
      AuthFlow: 'USER_PASSWORD_AUTH',
      AuthParameters: { USERNAME: 'alice', SECRET_HASH: expect.any(String) },
    });
    await request
      .agent(app.getHttpServer())
      .set('X-API-Key', 'test-api-key')
      .post('/auth/new-password')
      .send({ user: 'alice', session: 'one', password: 'newPassword' })
      .expect(200, {
        user: 'alice',
        step: 'MFA_SETUP',
        session: 'three',
        secret: 'SEED',
      });
    await request
      .agent(app.getHttpServer())
      .set('X-API-Key', 'test-api-key')
      .post('/auth/mfa')
      .send({
        user: 'alice',
        session: 'three',
        step: 'MFA_SETUP',
        code: '123456',
      })
      .expect('Cache-Control', 'no-store')
      .expect(200, {
        accessToken: 'access',
        expiresAt: user.exp,
      });
    expect(send.mock.calls[4][0].input).toMatchObject({
      ChallengeName: 'MFA_SETUP',
      Session: 'four',
    });
    expect(verify).toHaveBeenCalledWith('access');
  });

  it('requires TOTP on sign-in and returns only the access token and its fixed expiry', async () => {
    send.mockResolvedValueOnce(authenticated);
    await login().expect(403);
    send
      .mockResolvedValueOnce({
        ChallengeName: 'SOFTWARE_TOKEN_MFA',
        Session: 'one',
      })
      .mockResolvedValueOnce(authenticated);
    await login().expect(200, {
      user: 'alice',
      step: 'SOFTWARE_TOKEN_MFA',
      session: 'one',
    });
    await mfa().expect(200, { accessToken: 'access', expiresAt: user.exp });
    expect(
      send.mock.calls[2][0].input.ChallengeResponses.SOFTWARE_TOKEN_MFA_CODE,
    ).toBe('012345');
    await api().get('/auth/me').expect(401);
    await me().expect(200, {
      sub: user.sub,
      username: user.username,
      groups: ['wallet-admin'],
      admin: true,
      exp: user.exp,
    });
    expect(send.mock.calls[3][0]).toBeInstanceOf(GetUserCommand);
    expect(send.mock.calls[3][0].input).toEqual({ AccessToken: 'access' });
  });

  it('requires a verified bearer token for logout and rejects a revoked JWT afterwards', async () => {
    await api().post('/auth/logout').expect(401);
    expect(send).not.toHaveBeenCalled();
    await api()
      .post('/auth/logout')
      .set('Authorization', 'Bearer access')
      .expect(204);
    expect(verify).toHaveBeenCalledWith('access');
    expect(send.mock.calls[1][0]).toBeInstanceOf(GlobalSignOutCommand);
    expect(send.mock.calls[1][0].input).toEqual({ AccessToken: 'access' });
    send.mockRejectedValue(
      Object.assign(new Error(), { name: 'NotAuthorizedException' }),
    );
    await me().expect(401);
    await api()
      .get('/wallets')
      .set('Authorization', 'Bearer access')
      .expect(401);
  });

  it('rejects missing or expired exp and distinguishes permission and upstream failures', async () => {
    for (const exp of [undefined, Math.floor(Date.now() / 1000)]) {
      verify.mockResolvedValueOnce({ ...user, exp });
      await me().expect(401);
    }
    verify.mockRejectedValueOnce(
      new FetchError('https://example.invalid', 'offline'),
    );
    expect((await me().expect(503)).body.code).toBe('AUTH_UNAVAILABLE');
    expect(send).not.toHaveBeenCalled();
    send.mockRejectedValueOnce(
      Object.assign(new Error(), { name: 'ForbiddenException' }),
    );
    await me().expect(403);
    send.mockRejectedValueOnce(new Error('offline'));
    expect((await me().expect(503)).body.code).toBe('AUTH_UNAVAILABLE');
  });

  it('rejects malformed input, inaccessible accounts, invalid tokens and missing groups', async () => {
    await request
      .agent(app.getHttpServer())
      .set('X-API-Key', 'test-api-key')
      .post('/auth/login')
      .send({ user: 'alice' })
      .expect(400);
    send
      .mockRejectedValueOnce(
        Object.assign(new Error('sensitive'), {
          name: 'NotAuthorizedException',
        }),
      )
      .mockResolvedValue(authenticated);
    const failed = await login().expect(401);
    expect(failed.text).not.toContain('sensitive');
    verify
      .mockRejectedValueOnce(new Error('invalid JWT'))
      .mockResolvedValueOnce({ ...user, 'cognito:groups': [] });
    await mfa().expect(401);
    await mfa().expect(403);
  });
});
