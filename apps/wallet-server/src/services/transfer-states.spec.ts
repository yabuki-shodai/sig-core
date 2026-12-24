import { describe, expect, it } from 'vitest';
import { canTransitionTransfer } from './transfer-states.ts';

describe('canTransitionTransfer', () => {
  it.each([
    ['pending', 'prepared'],
    ['prepared', 'awaiting_approval'],
    ['awaiting_approval', 'approved'],
    ['awaiting_approval', 'rejected'],
    ['approved', 'signing'],
    ['signing', 'signed'],
    ['signing', 'failed'],
    ['signed', 'broadcasting'],
    ['broadcasting', 'broadcast_unknown'],
    ['broadcasting', 'broadcast'],
    ['broadcast_unknown', 'broadcast'],
    ['broadcast_unknown', 'confirmed'],
    ['broadcasting', 'confirmed'],
    ['confirmed', 'failed'],
    ['broadcast', 'confirmed'],
    ['confirmed', 'broadcast'],
  ] as const)('%s から %s に進める', (from, to) => {
    expect(canTransitionTransfer(from, to)).toBe(true);
  });

  it.each([
    ['pending', 'signing'],
    ['prepared', 'signing'],
    ['awaiting_approval', 'signing'],
    ['rejected', 'signing'],
    ['rejected', 'broadcasting'],
    ['approved', 'broadcasting'],
    ['signing', 'broadcasting'],
    ['broadcasting', 'broadcasting'],
    ['broadcast_unknown', 'pending'],
    ['broadcast_unknown', 'broadcasting'],
    ['broadcast', 'broadcasting'],
    ['confirmed', 'broadcasting'],
    ['failed', 'broadcasting'],
  ] as const)('%s から %s への遷移を拒否する', (from, to) => {
    expect(canTransitionTransfer(from, to)).toBe(false);
  });
});
