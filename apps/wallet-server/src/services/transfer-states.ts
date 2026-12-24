import type { TransferStatus } from 'types';

const transitions: Record<TransferStatus, readonly TransferStatus[]> = {
  pending: ['prepared'],
  prepared: ['awaiting_approval'],
  awaiting_approval: ['approved', 'rejected'],
  approved: ['signing'],
  rejected: [],
  signing: ['signed', 'failed'],
  signed: ['broadcasting'],
  broadcasting: ['broadcast', 'broadcast_unknown', 'failed'],
  broadcast_unknown: ['broadcast', 'broadcasting', 'failed'],
  broadcast: ['confirmed', 'failed'],
  confirmed: ['broadcast'],
  failed: [],
};

export function canTransitionTransfer(from: TransferStatus, to: TransferStatus) {
  return transitions[from].includes(to);
}
