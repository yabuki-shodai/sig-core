import type { APIGatewayProxyEvent } from 'aws-lambda';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { handler as createWallet } from '../../src/handlers/wallet/create-handler.ts';
import { handler as getWallet } from '../../src/handlers/wallet/get-handler.ts';
import { handler as getInfo } from '../../src/handlers/wallet/key-info-handler.ts';
import { mockWalletAws } from '../helpers/wallet-api-mocks.ts';

const getWalletEvent = { httpMethod: 'GET' } as APIGatewayProxyEvent;

beforeEach(() => {
  vi.stubEnv('BITCOIN_NETWORK', 'testnet');
  mockWalletAws();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

test('key-info returns only the BIP48 public metadata for the stored wallet', async () => {
  expect((await getInfo()).statusCode).toBe(404);
  const created = await createWallet();
  const wallet = JSON.parse(created.body) as {
    id: string;
    extended_public_key: string;
  };
  const info = await getInfo();
  expect(info.statusCode).toBe(200);
  expect(JSON.parse(info.body)).toEqual({
    id: wallet.id,
    network: 'testnet',
    master_fingerprint: expect.stringMatching(/^[a-f0-9]{8}$/) as unknown,
    derivation_path: "m/48'/1'/0'/2'",
    account_extended_public_key: expect.stringMatching(/^tpub/) as unknown,
  });
  expect(info.body).not.toContain(wallet.extended_public_key);
  expect(created.body).not.toContain('account_extended_public_key');
});

test('GET returns 404 before a wallet is created', async () => {
  const response = await getWallet(getWalletEvent);

  expect(response.statusCode).toBe(404);
  expect(response.body).toBe('Wallet not found');
});

test('legacy wallet stays readable and is never replaced', async () => {
  vi.restoreAllMocks();
  mockWalletAws({
    id: { S: 'legacy' },
    extended_public_key: { S: 'old-key' },
    created_at: { S: '2026-01-01T00:00:00Z' },
  });
  expect((await getInfo()).statusCode).toBe(409);
  expect((await createWallet()).statusCode).toBe(409);
  const response = await getWallet(getWalletEvent);
  expect(response.statusCode).toBe(200);
  expect(response.body).toContain('old-key');
});

test('POST creates a wallet and GET returns the same public information', async () => {
  const created = await createWallet();
  expect(created.statusCode).toBe(200);

  const fetched = await getWallet(getWalletEvent);
  const responseBody: unknown = JSON.parse(created.body);

  expect(fetched.statusCode).toBe(200);
  expect(fetched.body).toBe(created.body);
  expect(responseBody).toHaveProperty('id');
  expect(responseBody).toHaveProperty('extended_public_key');
  expect(responseBody).toHaveProperty('created_at');
  expect(responseBody).not.toHaveProperty('seed');
  expect(responseBody).not.toHaveProperty('encrypted_seed');
});

test('a second POST returns 409 and preserves the first wallet', async () => {
  const first = await createWallet();
  expect(first.statusCode).toBe(200);

  const duplicate = await createWallet();
  const fetched = await getWallet(getWalletEvent);

  expect(duplicate.statusCode).toBe(409);
  expect(duplicate.body).toBe('Wallet already exists');
  expect(fetched.statusCode).toBe(200);
  expect(fetched.body).toBe(first.body);
});
