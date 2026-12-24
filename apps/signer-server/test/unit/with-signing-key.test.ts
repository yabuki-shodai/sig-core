import type { HDKey } from '@scure/bip32';
import {
  KMSClient,
  DecryptCommand,
  type DecryptCommandOutput,
} from '@aws-sdk/client-kms';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deriveWalletKeys } from '../../src/blockchain/bitcoin/keys.ts';
import { errorResponse } from '../../src/responses/error-response.ts';
import { withSigningKey } from '../../src/services/with-signing-key.ts';
import { mockWalletAws } from '../helpers/wallet-api-mocks.ts';

const { keyInfo, extendedPublicKey } = deriveWalletKeys(
  Buffer.alloc(32, 1),
  'testnet',
);
const expected = { ...keyInfo, id: 'registered' };
const response = {
  signer_id: expected.id,
  request_id: 'request',
  plan_id: 'plan',
  signatures: [
    {
      input_index: 0,
      public_key: '02' + '01'.repeat(32),
      signature: '300602010102010101',
    },
  ],
};

function setup(seed: Uint8Array, storedKey = extendedPublicKey) {
  vi.stubEnv('BITCOIN_NETWORK', 'testnet');
  mockWalletAws({
    id: { S: expected.id },
    network: { S: expected.network },
    extended_public_key: { S: storedKey },
    encrypted_seed: { B: Uint8Array.of(10, 20) },
    master_fingerprint: { S: expected.master_fingerprint },
    derivation_path: { S: expected.derivation_path },
    account_extended_public_key: { S: expected.account_extended_public_key },
  });
  const kms: { send(command: DecryptCommand): Promise<DecryptCommandOutput> } =
    KMSClient.prototype;
  return vi
    .spyOn(kms, 'send')
    .mockResolvedValue({ $metadata: {}, Plaintext: seed });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('withSigningKey', () => {
  it('登録鍵の一致を確認し、設定されたKMS鍵と暗号文だけで復号する', async () => {
    const seed = Buffer.alloc(32, 1);
    const kms = setup(seed);
    const sign = vi.fn((root: HDKey) => {
      expect(root.publicExtendedKey).toBe(extendedPublicKey);
      expect(root.privateKey).toBeTruthy();
      return response;
    });
    await expect(withSigningKey(expected, sign)).resolves.toEqual(response);
    const command = kms.mock.calls[0][0];
    expect(command).toBeInstanceOf(DecryptCommand);
    expect(command.input).toEqual({
      KeyId: 'test-key',
      CiphertextBlob: Uint8Array.of(10, 20),
      EncryptionAlgorithm: 'SYMMETRIC_DEFAULT',
    });
    expect(seed).toEqual(Buffer.alloc(32));
    expect(sign.mock.calls[0][0].privateKey).toBeNull();
  });
  it('別Signerの依頼は復号前に拒否する', async () => {
    const kms = setup(Buffer.alloc(32, 1));
    const sign = vi.fn(() => response);
    await expect(
      withSigningKey({ ...expected, id: 'other' }, sign),
    ).rejects.toThrow('Signing failed');
    expect(kms).not.toHaveBeenCalled();
    expect(sign).not.toHaveBeenCalled();
  });
  it.each([
    [32, 2, extendedPublicKey],
    [31, 1, extendedPublicKey],
    [32, 1, 'wrong-key'],
  ] as const)(
    '不正なシードや登録鍵の不一致では署名せず消去する (%i, %i)',
    async (length, value, storedKey) => {
      const seed = Buffer.alloc(length, value);
      setup(seed, storedKey);
      const sign = vi.fn(() => response);
      await expect(withSigningKey(expected, sign)).rejects.toThrow(
        'Signing failed',
      );
      expect(seed).toEqual(Buffer.alloc(length));
      expect(sign).not.toHaveBeenCalled();
    },
  );
  it('署名失敗時も消去し、例外の内容を外部に出さない', async () => {
    const seed = Buffer.alloc(32, 1);
    setup(seed);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const sign = vi.fn<(root: HDKey) => never>(() => {
      throw new Error('sensitive detail');
    });
    const result = await withSigningKey(expected, sign).catch(errorResponse);
    expect(result).toMatchObject({
      statusCode: 500,
      body: 'Internal server error',
    });
    expect(log.mock.calls).toEqual([['[signer-server] wallet', 500]]);
    expect(seed).toEqual(Buffer.alloc(32));
    expect(sign.mock.calls[0][0].privateKey).toBeNull();
  });
  it('KMSの拒否時に署名しない', async () => {
    const kms = setup(Buffer.alloc(32, 1));
    kms.mockRejectedValueOnce(new Error('secret KMS details'));
    const sign = vi.fn(() => response);
    await expect(withSigningKey(expected, sign)).rejects.toThrow(
      'Signing failed',
    );
    expect(sign).not.toHaveBeenCalled();
  });
  it('秘密情報を含むコールバック結果は返さない', async () => {
    const seed = Buffer.alloc(32, 1);
    setup(seed);
    await expect(
      withSigningKey(expected, () => ({ ...response, seed })),
    ).rejects.toThrow('Signing failed');
    expect(seed).toEqual(Buffer.alloc(32));
  });
});
