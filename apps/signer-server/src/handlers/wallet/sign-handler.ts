import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { isSigningRequest } from '../../dto/signing.ts';
import { errorResponse } from '../../responses/error-response.ts';
import { jsonResponse } from '../../responses/json-response.ts';
import { signTransfer } from '../../services/sign-transfer.ts';

function authorized(caller: string | null | undefined) {
  const allowed = process.env.ALLOWED_CALLER_ARN;
  if (!allowed || !caller) return false;
  if (
    /^arn:aws:iam::\d{12}:user\/(?:[\w+=,.@-]+\/)*[\w+=,.@-]{1,64}$/.test(
      allowed,
    )
  )
    return caller === allowed;
  // STS のセッション名だけを除き、アカウントとロール名の両方を照合する。
  const session =
    /^arn:aws:sts::(\d{12}):assumed-role\/([\w+=,.@-]{1,64})\/[\w+=,.@-]{2,64}$/.exec(
      caller,
    );
  return (
    !!session &&
    allowed === 'arn:aws:iam::' + session[1] + ':role/' + session[2]
  );
}

export async function handler(
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> {
  if (event.httpMethod !== 'POST')
    return jsonResponse(405, { message: 'Method not allowed' });
  if (!authorized(event.requestContext?.identity?.userArn))
    return jsonResponse(403, { message: 'Forbidden' });
  let body: unknown;
  try {
    if (!event.body || event.isBase64Encoded) throw new Error('Invalid body');
    body = JSON.parse(event.body);
  } catch {
    return jsonResponse(400, { message: 'Invalid signing request' });
  }
  if (!isSigningRequest(body))
    return jsonResponse(400, { message: 'Invalid signing request' });
  if (body.target.wallet_id !== process.env.WALLET_ID)
    return jsonResponse(403, { message: 'Forbidden' });
  try {
    return jsonResponse(200, await signTransfer(body));
  } catch (error) {
    return errorResponse(error);
  }
}
