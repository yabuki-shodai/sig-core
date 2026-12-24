import { HttpException } from '@nestjs/common';
import { STATUS_CODES } from 'node:http';
import { errorStatus, type ErrorCode } from 'types';

const messages: Record<ErrorCode, string> = {
  API_KEY_INVALID: 'Invalid API key',
  NETWORK_MISMATCH: 'Bitcoin network mismatch',
  SIGNER_NOT_INITIALIZED: 'Signer not initialized',
  AUTH_UNAVAILABLE: 'Authentication service unavailable',
  SIGNER_UNAVAILABLE: 'Signer unavailable',
  EXPLORER_UNAVAILABLE: 'Bitcoin explorer unavailable',
};

export function apiError(code: ErrorCode) {
  const statusCode = errorStatus[code];
  return new HttpException(
    {
      statusCode,
      error: STATUS_CODES[statusCode],
      message: messages[code],
      code,
    },
    statusCode,
  );
}
