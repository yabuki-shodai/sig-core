import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { ApprovalDecision, ApprovalRecord } from 'types';

export function approvalStatus(
  record: ApprovalRecord,
  { username, decision }: ApprovalDecision,
): ApprovalRecord['status'] {
  if (record.requested_by === username) throw new ForbiddenException();
  if (record.decisions.some((entry) => entry.username === username))
    throw new ConflictException();

  if (decision === 'reject') return 'rejected';
  return record.decisions.some((entry) => entry.decision === 'approve')
    ? 'approved'
    : 'pending';
}
