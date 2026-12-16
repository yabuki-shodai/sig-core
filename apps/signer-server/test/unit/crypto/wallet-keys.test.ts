import { expect, test } from 'vitest';
import { WalletKeys } from '../../../src/crypto/wallet-keys.ts';

test('creates an xpub on mainnet', async () => {
  const walletKeys = new WalletKeys(() => Promise.resolve(Uint8Array.of(1)));

  const { extendedPublicKey } = await walletKeys.create('test-key', 'mainnet');

  expect(extendedPublicKey.slice(0, 4)).toBe('xpub');
});

test('creates a tpub on testnet and clears the seed after encryption', async () => {
  const ciphertext = Uint8Array.of(1, 2, 3);
  let plaintextSeed: Uint8Array | undefined;
  const walletKeys = new WalletKeys((keyId, seed) => {
    expect(keyId).toBe('test-key');
    expect(seed).toHaveLength(32);
    plaintextSeed = seed;
    return Promise.resolve(ciphertext);
  });

  const { extendedPublicKey, encryptedSeed } = await walletKeys.create(
    'test-key',
    'testnet',
  );

  expect(extendedPublicKey.slice(0, 4)).toBe('tpub');
  expect(encryptedSeed).toEqual(ciphertext);
  expect(plaintextSeed?.every((byte) => byte === 0)).toBe(true);
});

test('returns a wallet error and clears the seed when encryption fails', async () => {
  let plaintextSeed: Uint8Array | undefined;
  const walletKeys = new WalletKeys((_keyId, seed) => {
    plaintextSeed = seed;
    return Promise.reject(new Error('Encryption failed'));
  });

  await expect(walletKeys.create('test-key', 'mainnet')).rejects.toMatchObject({
    message: 'Wallet seed derivation or encryption failed',
    status: 500,
  });

  expect(plaintextSeed?.every((byte) => byte === 0)).toBe(true);
});
