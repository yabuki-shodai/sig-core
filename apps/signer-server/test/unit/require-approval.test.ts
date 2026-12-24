import {
  GetParameterCommand,
  SSMClient,
  type GetParameterCommandOutput,
} from '@aws-sdk/client-ssm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApprovalTarget } from 'types';
import { requireApproval } from '../../src/services/require-approval.ts';

const target: ApprovalTarget = {
  request_id: 'request-1',
  wallet_id: 'wallet',
  requested_by: 'alice',
  destination: 'destination',
  amount_sats: 500,
  fee_rate_sat_vb: 1,
  plan: {
    id: 'plan-1',
    network: 'testnet',
    psbt: 'cHNidP8=',
    inputs: [
      {
        txid: 'ab'.repeat(32),
        vout: 0,
        chain: 0,
        address_index: 0,
        value_sats: 1000,
      },
    ],
    fee_sats: 150,
    change: { address: 'change', address_index: 1, value_sats: 350 },
  },
};
const first = {
  username: 'bob',
  decision: 'approve',
  decided_at: '2026-01-01T00:00:00.000Z',
};
const second = { ...first, username: 'carol' };
const approved = { ...target, status: 'approved', decisions: [first, second] };
const lookup = vi.fn<typeof fetch>();

const ssm: {
  send: (command: GetParameterCommand) => Promise<GetParameterCommandOutput>;
} = SSMClient.prototype;
const arn = 'arn:aws:ssm:ap-northeast-1:123456789012:parameter/signer-a/token';
beforeEach(() => {
  vi.stubEnv('APPROVAL_API_ORIGIN', 'https://approvals.invalid');
  vi.stubEnv('APPROVAL_TOKEN_PARAMETER_ARN', arn);
  vi.spyOn(ssm, 'send').mockResolvedValue({
    $metadata: {},
    Parameter: { Type: 'SecureString', ARN: arn, Value: 'test' },
  });
  vi.stubEnv('BITCOIN_NETWORK', 'testnet');
  vi.stubGlobal('fetch', lookup);
});
afterEach(() => {
  vi.restoreAllMocks();
  lookup.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('requireApproval', () => {
  it.each(['signer-a-test', 'signer-b-test'])(
    '各署名者が自身の資格情報で照会する %s',
    async (token) => {
      const name = arn.replace('signer-a', token);
      vi.stubEnv('APPROVAL_TOKEN_PARAMETER_ARN', name);
      vi.mocked(ssm.send).mockResolvedValueOnce({
        $metadata: {},
        Parameter: { Type: 'SecureString', ARN: name, Value: token },
      });
      lookup.mockResolvedValue(Response.json(approved));
      await requireApproval(target);
      const command = vi.mocked(ssm.send).mock.calls[0][0];
      expect(command).toBeInstanceOf(GetParameterCommand);
      expect(command.input).toEqual({ Name: name, WithDecryption: true });
      const [url, options] = lookup.mock.calls[0];
      expect(url).toBe(
        'https://approvals.invalid/internal/approvals/request-1/plan-1',
      );
      expect(options).toMatchObject({
        method: 'GET',
        headers: { Authorization: 'Bearer ' + token },
        redirect: 'error',
      });
      expect(options?.signal).toBeInstanceOf(AbortSignal);
    },
  );

  it('申請・ウォレット・送金案の相違を拒否する', async () => {
    for (const override of [
      { status: 'pending' },
      { status: 'rejected' },
      { request_id: 'other' },
      { wallet_id: 'other' },
      { requested_by: 'other' },
      { amount_sats: 501 },
      { destination: 'other' },
      { plan: { ...target.plan, id: 'other' } },
      { plan: { ...target.plan, network: 'mainnet' } },
      { plan: { ...target.plan, psbt: 'other' } },
      { plan: { ...target.plan, change: null } },
    ]) {
      lookup.mockResolvedValueOnce(Response.json({ ...approved, ...override }));
      await expect(requireApproval(target)).rejects.toMatchObject({
        status: 409,
      });
    }
  });
  it('本人、重複、承認不足、却下、不正な履歴を拒否する', async () => {
    for (const decisions of [
      null,
      [first],
      [first, first],
      [first, second, second],
      [first, { ...second, username: 'alice' }],
      [{ ...first, decision: 'reject' }, second],
      [null, second],
      [first, { ...second, decided_at: 'invalid' }],
    ]) {
      lookup.mockResolvedValueOnce(Response.json({ ...approved, decisions }));
      await expect(requireApproval(target)).rejects.toMatchObject({
        status: 409,
      });
    }
  });
  it('承認先の障害や不正応答を承認済みとみなさない', async () => {
    lookup
      .mockRejectedValueOnce(new Error('sensitive error'))
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response('invalid json'));
    for (let i = 0; i < 3; i++)
      await expect(requireApproval(target)).rejects.toThrow(
        'Approval unavailable',
      );
  });
  it('別ネットワークやパス操作を含むIDでは照会しない', async () => {
    vi.stubEnv('BITCOIN_NETWORK', 'mainnet');
    await expect(requireApproval(target)).rejects.toMatchObject({
      status: 409,
    });
    vi.stubEnv('BITCOIN_NETWORK', 'testnet');
    await expect(
      requireApproval({ ...target, request_id: '../abc' }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      requireApproval({ ...target, plan: { ...target.plan, id: 'plan?foo' } }),
    ).rejects.toMatchObject({ status: 409 });
    expect(lookup).not.toHaveBeenCalled();
  });
  it('SSM取得失敗や別パラメータ、平文を拒否する', async () => {
    vi.mocked(ssm.send)
      .mockRejectedValueOnce(new Error('sensitive data'))
      .mockResolvedValueOnce({
        $metadata: {},
        Parameter: { ARN: arn, Value: 'test', Type: 'String' },
      })
      .mockResolvedValueOnce({
        $metadata: {},
        Parameter: { ARN: arn + '-other', Value: 'test', Type: 'SecureString' },
      });
    for (let i = 0; i < 3; i++)
      await expect(requireApproval(target)).rejects.toThrow(
        'Approval unavailable',
      );
    expect(lookup).not.toHaveBeenCalled();
  });
  it('不正な接続先や資格情報では送信しない', async () => {
    for (const origin of [
      'https://user@approvals.invalid',
      'http://approvals.invalid',
      'https://approvals.invalid/path',
      '',
    ]) {
      vi.stubEnv('APPROVAL_API_ORIGIN', origin);
      await expect(requireApproval(target)).rejects.toMatchObject({
        status: 500,
      });
    }
    vi.stubEnv('APPROVAL_API_ORIGIN', 'https://approvals.invalid');
    vi.stubEnv('APPROVAL_TOKEN_PARAMETER_ARN', '');
    await expect(requireApproval(target)).rejects.toMatchObject({
      status: 500,
    });
    expect(lookup).not.toHaveBeenCalled();
  });
});
