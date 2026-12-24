import { assert, describe, expect, it } from 'vitest';
import type { SigningRequest, SigningResponse } from 'types';
import { isSigningRequest, isSigningResponse } from '../../src/dto/signing.ts';

const key = {
  network: 'testnet',
  master_fingerprint: '00112233',
  derivation_path: "m/48'/1'/0'/2'",
} as const;
const request: SigningRequest = {
  signers: {
    A: {
      ...key,
      id: 'signer-a',
      account_extended_public_key: 'tpub' + 'a'.repeat(107),
    },
    B: {
      ...key,
      id: 'signer-b',
      account_extended_public_key: 'tpub' + 'b'.repeat(107),
    },
  },
  target: {
    request_id: 'request',
    wallet_id: 'wallet',
    requested_by: 'alice',
    destination: 'destination',
    amount_sats: 500,
    fee_rate_sat_vb: 1,
    plan: {
      id: 'plan',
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
  },
};
const { signers, target } = request;
const { plan } = target;
const signature = {
  input_index: 0,
  public_key: '02' + '01'.repeat(32),
  signature: '300602010102010101',
};
const response: SigningResponse = {
  request_id: target.request_id,
  plan_id: plan.id,
  signer_id: signers.A.id,
  signatures: [signature],
};

describe('署名APIの契約', () => {
  it.each([signers.A, signers.B])(
    '署名者 $id が共通の依頼と応答を読み書きできる',
    ({ id }) => {
      const incoming: unknown = JSON.parse(JSON.stringify(request));
      expect(isSigningRequest(incoming)).toBe(true);
      const outgoing: unknown = JSON.parse(
        JSON.stringify({ ...response, signer_id: id }),
      );
      expect(isSigningResponse(outgoing)).toBe(true);
    },
  );

  it('お釣りなしを許可し、欠落と型の不一致を拒否する', () => {
    const withPlan = (value: unknown) => ({
      ...request,
      target: { ...target, plan: value },
    });
    expect(isSigningRequest(withPlan({ ...plan, change: null }))).toBe(true);
    for (const value of [
      null,
      {},
      { ...request, signers: { A: signers.A } },
      withPlan({ ...plan, inputs: [] }),
      withPlan({ ...plan, fee_sats: '150' }),
      withPlan({ ...plan, psbt: null }),
    ]) {
      expect(isSigningRequest(value)).toBe(false);
    }
  });

  it('秘密情報や契約外の項目をネストの深さにかかわらず拒否する', () => {
    const copy = structuredClone(request);
    for (const node of [
      copy,
      copy.signers,
      copy.signers.B,
      copy.target,
      copy.target.plan,
      copy.target.plan.inputs[0],
      copy.target.plan.change,
    ]) {
      assert(node);
      const extra = Object.assign(node, { seed: 'forbidden' });
      expect(isSigningRequest(copy)).toBe(false);
      Reflect.deleteProperty(extra, 'seed');
    }
    expect(
      isSigningRequest({
        ...request,
        signers: {
          ...signers,
          A: {
            ...signers.A,
            account_extended_public_key: 'tprv' + 'a'.repeat(107),
          },
        },
      }),
    ).toBe(false);
    expect(isSigningResponse({ ...response, private_key: 'forbidden' })).toBe(
      false,
    );
    expect(
      isSigningResponse({
        ...response,
        signatures: [{ ...signature, seed: 'forbidden' }],
      }),
    ).toBe(false);
  });

  it('対象入力、圧縮公開鍵、SIGHASH_ALLを要求する', () => {
    expect(isSigningResponse({ ...response, signatures: [] })).toBe(false);
    for (const invalid of [
      { input_index: -1 },
      { public_key: '04' + '01'.repeat(32) },
      { signature: '300602010102010102' },
    ]) {
      expect(
        isSigningResponse({
          ...response,
          signatures: [{ ...signature, ...invalid }],
        }),
      ).toBe(false);
    }
  });
});
