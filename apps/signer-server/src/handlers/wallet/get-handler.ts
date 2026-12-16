import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { errorResponse } from '../../responses/error-response.ts';
import { jsonResponse } from '../../responses/json-response.ts';
import { getWallet } from '../../services/get-wallet.ts';

export async function handler(
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> {
  const omitBody = event.httpMethod === 'HEAD';
  if (event.httpMethod !== 'GET' && !omitBody) {
    return { statusCode: 405, headers: { Allow: 'GET,HEAD,POST' }, body: '' };
  }

  try {
    return jsonResponse(200, await getWallet(), omitBody);
  } catch (error) {
    return errorResponse(error, omitBody);
  }
}
