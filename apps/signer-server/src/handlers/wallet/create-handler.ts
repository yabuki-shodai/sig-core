import type { APIGatewayProxyResult } from 'aws-lambda';
import { errorResponse } from '../../responses/error-response.ts';
import { jsonResponse } from '../../responses/json-response.ts';
import { createWallet } from '../../services/create-wallet.ts';

export async function handler(): Promise<APIGatewayProxyResult> {
  try {
    return jsonResponse(200, await createWallet());
  } catch (error) {
    return errorResponse(error);
  }
}
