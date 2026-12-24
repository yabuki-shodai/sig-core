import { buildPsbt, multisigAddress, outputScript } from 'bitcoin';
import type { SigningRequest } from 'types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deriveWalletKeys } from '../../src/blockchain/bitcoin/keys.ts';
import { getKeyInfo } from '../../src/repositories/wallet-repository.ts';
import { verifyTransaction } from '../../src/services/verify-transaction.ts';

vi.mock('../../src/repositories/wallet-repository.ts', () => ({
  getKeyInfo: vi.fn(),
}));
const A = {
  id: 'signer-a',
  ...deriveWalletKeys(Buffer.alloc(32, 1), 'testnet').keyInfo,
};
const B = {
  id: 'signer-b',
  ...deriveWalletKeys(Buffer.alloc(32, 2), 'testnet').keyInfo,
};
const txid = 'ab'.repeat(32);
const request: SigningRequest = {
  signers: { A, B },
  target: {
    request_id: 'request-1',
    wallet_id: 'wallet-1',
    requested_by: 'alice',
    destination: multisigAddress(A, B, 0, 1),
    amount_sats: 3000,
    fee_rate_sat_vb: 1,
    plan: {
      id: 'plan-1',
      network: 'testnet',
      psbt: '',
      inputs: [
        { txid, vout: 0, value_sats: 3000, chain: 0, address_index: 0 },
        { txid, vout: 1, value_sats: 1000, chain: 1, address_index: 2 },
      ],
      fee_sats: 290,
      change: {
        address: multisigAddress(A, B, 1, 3),
        address_index: 3,
        value_sats: 710,
      },
    },
  },
};
const { target } = request;
const { plan } = target;
plan.psbt = buildPsbt(A, B, target, plan);
const parent = {
  txid,
  status: { confirmed: true },
  vout: plan.inputs.map((input) => ({
    value: input.value_sats,
    scriptpubkey: Buffer.from(
      outputScript(
        multisigAddress(A, B, input.chain, input.address_index),
        'testnet',
      ),
    ).toString('hex'),
  })),
};
const lookup = vi.fn<typeof fetch>();

function setup(slot: 'A' | 'B') {
  const peer = slot === 'A' ? B : A;
  vi.stubEnv('SIGNER_SLOT', slot);
  vi.stubEnv('PEER_SIGNER_ID', peer.id);
  vi.stubEnv('PEER_ACCOUNT_PUBLIC_KEY', peer.account_extended_public_key);
  vi.mocked(getKeyInfo).mockResolvedValue(request.signers[slot]);
}

beforeEach(() => {
  setup('A');
  vi.stubEnv('WALLET_TABLE_NAME', 'wallets');
  vi.stubEnv('WALLET_ID', target.wallet_id);
  vi.stubEnv('BITCOIN_NETWORK', 'testnet');
  vi.stubEnv('ESPLORA_URL', 'https://explorer.invalid/testnet/api/');
  vi.stubGlobal('fetch', lookup);
});
afterEach(() => {
  lookup.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('verifyTransaction', () => {
  it.each(['A', 'B'] as const)(
    'Signer %s が受取・お釣りの両入力を照合する',
    async (slot) => {
      setup(slot);
      lookup.mockResolvedValueOnce(Response.json(parent));
      await expect(verifyTransaction(request)).resolves.toEqual(
        request.signers[slot],
      );
      expect(lookup).toHaveBeenCalledTimes(1);
      const [url, options] = lookup.mock.calls[0];
      expect(url instanceof URL ? url.href : url).toBe(
        'https://explorer.invalid/testnet/api/tx/' + txid,
      );
      expect(options?.redirect).toBe('error');
      expect(options?.signal).toBeInstanceOf(AbortSignal);
    },
  );

  it('宛先の差し替えを拒否する', async () => {
    await expect(
      verifyTransaction({
        ...request,
        target: { ...target, destination: multisigAddress(A, B, 0, 2) },
      }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('お釣りなしの計画への出力追加を拒否する', async () => {
    const noChange = {
      ...target,
      amount_sats: 3753,
      plan: { ...plan, fee_sats: 247, change: null },
    };
    await expect(
      verifyTransaction({ ...request, target: noChange }),
    ).rejects.toMatchObject({ status: 409 });
    noChange.plan.psbt = buildPsbt(A, B, noChange, noChange.plan);
    lookup.mockResolvedValueOnce(Response.json(parent));
    await expect(
      verifyTransaction({ ...request, target: noChange }),
    ).resolves.toEqual(A);
  });
  it('手数料の上乗せはPSBTも作り直した場合に拒否する', async () => {
    const modified = structuredClone(plan);
    modified.fee_sats += 1;
    if (modified.change) modified.change.value_sats -= 1;
    modified.psbt = buildPsbt(A, B, target, modified);
    await expect(
      verifyTransaction({ ...request, target: { ...target, plan: modified } }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('お釣りアドレスの差し替えを拒否する', async () => {
    const modified = {
      ...plan,
      change: {
        address: target.destination,
        address_index: 3,
        value_sats: 710,
      },
    };
    await expect(
      verifyTransaction({ ...request, target: { ...target, plan: modified } }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('登録鍵・対向鍵・対象ウォレット・ネットワークを照合する', async () => {
    for (const [name, value] of [
      ['SIGNER_SLOT', 'X'],
      ['WALLET_ID', 'other'],
      ['BITCOIN_NETWORK', 'mainnet'],
      ['PEER_SIGNER_ID', A.id],
      ['PEER_ACCOUNT_PUBLIC_KEY', A.account_extended_public_key],
    ]) {
      const original = process.env[name];
      vi.stubEnv(name, value);
      await expect(verifyTransaction(request)).rejects.toMatchObject({
        status: 409,
      });
      vi.stubEnv(name, original);
    }
    vi.mocked(getKeyInfo).mockResolvedValueOnce(B);
    await expect(verifyTransaction(request)).rejects.toMatchObject({
      status: 409,
    });
    expect(lookup).not.toHaveBeenCalled();
  });
  it('親取引の未承認・txid不一致・出力欠落・金額やスクリプトの不一致を拒否する', async () => {
    const [first, second] = parent.vout;
    for (const modified of [
      { status: { confirmed: false } },
      { txid: 'cc'.repeat(32) },
      { vout: [first] },
      { vout: [first, { ...second, value: 1001 }] },
      { vout: [first, { ...second, scriptpubkey: first.scriptpubkey }] },
    ]) {
      lookup.mockResolvedValueOnce(Response.json({ ...parent, ...modified }));
      await expect(verifyTransaction(request)).rejects.toThrow();
    }
  });
  it('HTTPS以外や通信障害では署名に進めず、通信エラーの詳細を出さない', async () => {
    lookup.mockRejectedValueOnce(new Error('sensitive detail'));
    await expect(verifyTransaction(request)).rejects.toThrow(
      'Parent transaction unavailable',
    );
    vi.stubEnv('ESPLORA_URL', 'http://explorer.invalid');
    await expect(verifyTransaction(request)).rejects.toThrow(
      'Parent transaction unavailable',
    );
    expect(lookup).toHaveBeenCalledTimes(1);
  });
});
