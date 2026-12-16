import type { APIGatewayProxyEvent } from 'aws-lambda';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { handler as createWallet } from '../../src/handlers/wallet/create-handler.ts';
import { handler as getWallet } from '../../src/handlers/wallet/get-handler.ts';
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

test('GET returns 404 before a wallet is created', async () => {
  const response = await getWallet(getWalletEvent);

  expect(response.statusCode).toBe(404);
  expect(response.body).toBe('Wallet not found');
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
