import { isDeepStrictEqual } from 'node:util';
import type { ApprovalTarget } from 'types';
import { getApproval } from '../clients/approval-client.ts';
import { WalletError } from '../errors/wallet-error.ts';

function approver(value: unknown) {
  if (
    !value ||
    typeof value !== 'object' ||
    !('decision' in value) ||
    value.decision !== 'approve' ||
    !('username' in value) ||
    typeof value.username !== 'string' ||
    !value.username ||
    value.username.trim() !== value.username ||
    !('decided_at' in value) ||
    typeof value.decided_at !== 'string' ||
    !Number.isFinite(Date.parse(value.decided_at))
  )
    return undefined;
  return value.username;
}

function matchesApproval(target: ApprovalTarget, record: unknown) {
  if (
    !record ||
    typeof record !== 'object' ||
    !('status' in record) ||
    !('decisions' in record)
  )
    return false;
  const { status, decisions, ...approvedTarget } = record;
  if (
    status !== 'approved' ||
    !Array.isArray(decisions) ||
    decisions.length !== 2 ||
    !isDeepStrictEqual(approvedTarget, target)
  )
    return false;
  const first = approver(decisions[0]);
  const second = approver(decisions[1]);
  return (
    first &&
    second &&
    first !== second &&
    first !== target.requested_by &&
    second !== target.requested_by
  );
}

export async function requireApproval(target: ApprovalTarget): Promise<void> {
  if (target.plan.network !== process.env.BITCOIN_NETWORK)
    throw new WalletError(409, 'Approval network mismatch');
  const record = await getApproval(target.request_id, target.plan.id);
  if (!matchesApproval(target, record))
    throw new WalletError(409, 'Transfer not approved');
}
