import { WalletError } from '../errors/wallet-error.ts';

export async function getApproval(
  requestId: string,
  planId: string,
): Promise<unknown> {
  const id = /^[A-Za-z0-9-]+$/;
  if (!id.test(requestId) || !id.test(planId))
    throw new WalletError(409, 'Invalid approval identifier');
  try {
    const origin = new URL(process.env.APPROVAL_API_ORIGIN ?? '');
    const token = process.env.APPROVAL_SIGNER_TOKEN;
    if (
      origin.protocol !== 'https:' ||
      origin.href !== origin.origin + '/' ||
      !token ||
      /\s/.test(token)
    )
      throw new Error('Invalid approval settings');
    const response = await fetch(
      origin.origin + '/internal/approvals/' + requestId + '/' + planId,
      {
        method: 'GET',
        headers: { Authorization: 'Bearer ' + token },
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      },
    );
    if (response.status !== 200) throw new Error('Approval lookup failed');
    return await response.json();
  } catch {
    throw new WalletError(500, 'Approval unavailable');
  }
}
