import type { APIGatewayProxyEvent } from 'aws-lambda';
import { beforeEach, afterEach, it, describe, expect, vi } from 'vitest';
import { handler } from '../../src/handlers/wallet/sign-handler.ts';
import { signTransfer } from '../../src/services/sign-transfer.ts';
import { request } from '../helpers/signing-request.ts';

vi.mock('../../src/services/sign-transfer.ts', () => ({
  signTransfer: vi.fn(),
}));
const user = 'arn:aws:iam::123456789012:user/service/wallet';
const role = 'arn:aws:iam::123456789012:role/wallet';
const session = 'arn:aws:sts::123456789012:assumed-role/wallet/test-session';
const response = {
  signer_id: request.signers.A.id,
  request_id: request.target.request_id,
  plan_id: request.target.plan.id,
  signatures: [
    {
      input_index: 0,
      public_key: '02' + 'ab'.repeat(32),
      signature: '300602010102010101',
    },
  ],
};

function event(userArn: string | null = user) {
  return {
    httpMethod: 'POST',
    path: '/wallet/sign',
    requestContext: { identity: { userArn } },
    isBase64Encoded: false,
    body: JSON.stringify(request),
  } as APIGatewayProxyEvent;
}
beforeEach(() => {
  vi.stubEnv('WALLET_ID', request.target.wallet_id);
  vi.stubEnv('ALLOWED_CALLER_ARN', user);
  vi.mocked(signTransfer).mockResolvedValue(response);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe('POST /wallet/sign', () => {
  it.each([
    [user, user],
    [role, session],
  ])('許可された呼び出し元 %s のみ署名できる', async (allowed, caller) => {
    vi.stubEnv('ALLOWED_CALLER_ARN', allowed);
    const result = await handler(event(caller));
    expect(result.statusCode).toBe(200);
    expect(JSON.parse(result.body)).toEqual(response);
    expect(signTransfer).toHaveBeenCalledWith(request);
  });
  it('認証情報の欠落やヘッダーの偽装を拒否する', async () => {
    const result = await handler({
      ...event(null),
      headers: { 'x-user-arn': user },
    });
    expect(result.statusCode).toBe(403);
    expect(signTransfer).not.toHaveBeenCalled();
  });
  it.each([
    [user, session],
    [role, session + '/'],
    [role, session.replace('wallet', 'wallet-other')],
    [role, session.replace('123456789012', '123456789013')],
    [role, session.replace('test-session', '')],
    [session, session],
    [role.replace('role/', 'role/path/'), session],
    ['', ''],
  ])(
    '認可条件 %s に合わない呼び出し元 %s を拒否する',
    async (allowed, caller) => {
      vi.stubEnv('ALLOWED_CALLER_ARN', allowed);
      expect((await handler(event(caller))).statusCode).toBe(403);
      expect(signTransfer).not.toHaveBeenCalled();
    },
  );
  it('別ウォレットの依頼を拒否する', async () => {
    vi.stubEnv('WALLET_ID', 'other');
    expect((await handler(event())).statusCode).toBe(403);
    expect(signTransfer).not.toHaveBeenCalled();
  });
  it('不正なメソッド、本文、契約外の入力を拒否する', async () => {
    expect((await handler({ ...event(), httpMethod: 'GET' })).statusCode).toBe(
      405,
    );
    for (const body of [
      null,
      '{',
      '{}',
      JSON.stringify({ ...request, seed: 'secret' }),
    ]) {
      const result = await handler({ ...event(), body });
      expect(result.statusCode).toBe(400);
      expect(result.body).not.toContain('secret');
    }
    expect(signTransfer).not.toHaveBeenCalled();
  });
  it('例外を応答やログに含めない', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(signTransfer).mockRejectedValueOnce(new Error('secret'));
    const result = await handler(event());
    expect(result.statusCode).toBe(500);
    expect(result.body).not.toContain('secret');
    expect(log.mock.calls).toEqual([['[signer-server] wallet', 500]]);
  });
});
