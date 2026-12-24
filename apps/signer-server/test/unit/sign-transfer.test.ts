import { secp256k1 } from '@noble/curves/secp256k1.js';
import { HDKey } from '@scure/bip32';
import { SigHash, Transaction } from '@scure/btc-signer';
import { testnetVersions } from 'bitcoin';
import {
  afterEach,
  assert,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { deriveWalletKeys } from '../../src/blockchain/bitcoin/keys.ts';
import { getApproval } from '../../src/clients/approval-client.ts';
import { confirmedOutputs } from '../../src/clients/esplora-client.ts';
import { decryptSeed } from '../../src/clients/kms-client.ts';
import {
  getKeyInfo,
  getSigningWallet,
} from '../../src/repositories/wallet-repository.ts';
import { signTransfer } from '../../src/services/sign-transfer.ts';
import { request, parent } from '../helpers/signing-request.ts';

vi.mock('../../src/clients/approval-client.ts', () => ({
  getApproval: vi.fn(),
}));
vi.mock('../../src/clients/esplora-client.ts', () => ({
  confirmedOutputs: vi.fn(),
}));
vi.mock('../../src/clients/kms-client.ts', () => ({ decryptSeed: vi.fn() }));
vi.mock('../../src/repositories/wallet-repository.ts', () => ({
  getKeyInfo: vi.fn(),
  getSigningWallet: vi.fn(),
}));

const { target, signers } = request;
const { plan } = target;
function setup(slot: 'A' | 'B') {
  const info = signers[slot];
  const peer = slot === 'A' ? signers.B : signers.A;
  vi.stubEnv('SIGNER_SLOT', slot);
  vi.stubEnv('PEER_SIGNER_ID', peer.id);
  vi.stubEnv('PEER_ACCOUNT_PUBLIC_KEY', peer.account_extended_public_key);
  const seed = Buffer.alloc(32, slot === 'A' ? 1 : 2);
  const { extendedPublicKey } = deriveWalletKeys(seed, 'testnet');
  vi.mocked(getKeyInfo).mockResolvedValue(info);
  vi.mocked(getSigningWallet).mockResolvedValue({
    info,
    extendedPublicKey,
    encryptedSeed: Buffer.of(1),
  });
  vi.mocked(decryptSeed).mockResolvedValue(seed);
}

beforeEach(() => {
  vi.stubEnv('WALLET_TABLE_NAME', 'wallets');
  vi.stubEnv('WALLET_KMS_KEY_ID', 'test');
  vi.stubEnv('WALLET_ID', target.wallet_id);
  vi.stubEnv('BITCOIN_NETWORK', 'testnet');
  vi.mocked(getApproval).mockResolvedValue({
    ...target,
    status: 'approved',
    decisions: ['bob', 'carol'].map((username) => ({
      username,
      decision: 'approve',
      decided_at: '2026-01-01T00:00:00Z',
    })),
  });
  vi.mocked(confirmedOutputs).mockResolvedValue(parent.vout);
  setup('A');
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe('signTransfer', () => {
  it('受取とお釣りに両者の有効な署名が揃うまで確定できない', async () => {
    const tx = Transaction.fromPSBT(Buffer.from(plan.psbt, 'base64'));
    for (const slot of ['A', 'B'] as const) {
      setup(slot);
      const result = await signTransfer(request);
      const signer = signers[slot];
      expect(result.signer_id).toBe(signer.id);
      expect(result.request_id).toBe(target.request_id);
      expect(result.plan_id).toBe(plan.id);
      expect(result.signatures).toHaveLength(2);
      const account = HDKey.fromExtendedKey(
        signer.account_extended_public_key,
        testnetVersions,
      );
      for (const { input_index, public_key, signature } of result.signatures) {
        const { chain, address_index } = plan.inputs[input_index];
        const expected = account
          .deriveChild(chain)
          .deriveChild(address_index).publicKey;
        assert(expected);
        const pub = Buffer.from(public_key, 'hex');
        const sig = Buffer.from(signature, 'hex');
        expect(pub.equals(expected)).toBe(true);
        expect(sig.at(-1)).toBe(SigHash.ALL);
        const { witnessScript, witnessUtxo } = tx.getInput(input_index);
        assert(witnessScript && witnessUtxo);
        const digest = tx.preimageWitnessV0(
          input_index,
          witnessScript,
          SigHash.ALL,
          witnessUtxo.amount,
        );
        expect(
          secp256k1.verify(sig.subarray(0, -1), digest, pub, {
            format: 'der',
            prehash: false,
          }),
        ).toBe(true);
        tx.updateInput(input_index, { partialSig: [[pub, sig]] });
      }
      if (slot === 'A') expect(() => tx.clone().finalize()).toThrow();
    }
    tx.finalize();
    expect(tx.extract().length).toBeGreaterThan(0);
  });
  it('承認失敗時は取引照会も鍵の復号も行わない', async () => {
    vi.mocked(getApproval).mockResolvedValueOnce({
      ...target,
      status: 'pending',
      decisions: [],
    });
    await expect(signTransfer(request)).rejects.toMatchObject({ status: 409 });
    expect(confirmedOutputs).not.toHaveBeenCalled();
    expect(decryptSeed).not.toHaveBeenCalled();
  });
  it('親出力の照合失敗時に復号しない', async () => {
    vi.mocked(confirmedOutputs).mockResolvedValueOnce([]);
    await expect(signTransfer(request)).rejects.toMatchObject({ status: 409 });
    expect(decryptSeed).not.toHaveBeenCalled();
  });
  it('入力署名失敗でも秘密鍵コピーを消去して部分結果を返さない', async () => {
    const sign = vi
      .spyOn(Transaction.prototype, 'signIdx')
      .mockImplementationOnce(() => {
        throw new Error('sensitive');
      });
    await expect(signTransfer(request)).rejects.toThrow('Signing failed');
    expect(sign.mock.calls[0][0]).toEqual(new Uint8Array(32));
  });
});
