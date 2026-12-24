import { expect, test, vi } from 'vitest';
import { errorResponse } from '../../src/responses/error-response.ts';
import { WalletError } from '../../src/errors/wallet-error.ts';

test('never exposes internal details in responses or logs', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    for (const error of [
      new WalletError(500, 'private'),
      new Error('private'),
    ]) {
      const response = errorResponse(error);
      expect(response.statusCode).toBe(500);
      expect(response.body).not.toContain('private');
      expect(errorResponse(error, true).body).toBe('');
    }
    expect(log).toHaveBeenCalledTimes(4);
    for (const args of log.mock.calls)
      expect(args).toEqual(['[signer-server] wallet', 500]);
  } finally {
    log.mockRestore();
  }
});
