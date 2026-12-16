import type { APIGatewayProxyResult } from 'aws-lambda';
import { WalletError } from '../errors/wallet-error.ts';
import { jsonResponse } from './json-response.ts';

const internalErrorMessage = 'Internal server error';

export function errorResponse(
  error: unknown,
  omitBody = false,
): APIGatewayProxyResult {
  if (error instanceof WalletError) {
    let message = error.message;
    if (error.status === 500) {
      console.warn(message);
      message = internalErrorMessage;
    }
    return {
      statusCode: error.status,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      body: omitBody ? '' : message,
    };
  }

  console.error(error);
  return jsonResponse(
    500,
    { statusCode: 500, message: internalErrorMessage },
    omitBody,
  );
}
