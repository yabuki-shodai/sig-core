import { ConflictException, NotFoundException } from '@nestjs/common';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ApprovalDecision, ApprovalTarget } from 'types';
import { ApprovalRepository } from './approval-repository.js';

const target: ApprovalTarget = {
  request_id: 'request',
  wallet_id: 'wallet',
  requested_by: 'alice',
  destination: 'destination',
  amount_sats: 900,
  fee_rate_sat_vb: 1,
  plan: {
    id: 'first',
    network: 'testnet',
    inputs: [
      {
        txid: 'a'.repeat(64),
        vout: 0,
        value_sats: 1000,
        chain: 0,
        address_index: 0,
      },
    ],
    fee_sats: 100,
    change: null,
    psbt: 'cHNidA==',
  },
};
const next = { ...target, plan: { ...target.plan, id: 'second' } };
const decision: ApprovalDecision = {
  username: 'bob',
  decision: 'approve',
  decided_at: '2026-01-01T00:00:00Z',
};
let dir: string;
let repository: ApprovalRepository;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'approval-'));
  vi.stubEnv('APPROVAL_DB_PATH', join(dir, 'approval.sqlite'));
  vi.stubEnv('BITCOIN_NETWORK', 'testnet');
  repository = new ApprovalRepository();
});
afterEach(() => {
  repository.onModuleDestroy();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true });
});

it('再起動後も判断履歴を復元し、同じ送金案への再提出で初期化しない', () => {
  repository.submit(target);
  repository.decide('request', 'first', decision, () => 'pending');
  repository.onModuleDestroy();
  repository = new ApprovalRepository();
  const saved = { ...target, status: 'pending', decisions: [decision] };
  expect(repository.get('request', 'first')).toEqual(saved);
  expect(repository.submit(target)).toEqual(saved);
  expect(repository.listPending()).toEqual([saved]);
  expect(() => repository.submit({ ...target, amount_sats: 1 })).toThrow(
    ConflictException,
  );
});

it('差し替え後に旧案の再提出、参照、判断を拒否する', () => {
  repository.submit(target);
  repository.decide('request', 'first', decision, () => 'pending');
  const saved = repository.submit(next);
  expect(saved.decisions).toEqual([]);
  expect(() => repository.submit(target)).toThrow(ConflictException);
  expect(() => repository.get('request', 'first')).toThrow(NotFoundException);
  expect(() =>
    repository.decide('request', 'first', decision, () => 'approved'),
  ).toThrow(NotFoundException);
  expect(repository.listPending()).toEqual([saved]);
});

it.each(['approved', 'rejected'] as const)(
  '別接続で%sが確定したら再操作と差し替えを拒否する',
  (status) => {
    repository.submit(target);
    const other = new ApprovalRepository();
    try {
      const saved = other.decide('request', 'first', decision, () => status);
      expect(() =>
        repository.decide('request', 'first', decision, () => 'pending'),
      ).toThrow(ConflictException);
      expect(() => repository.submit(next)).toThrow(ConflictException);
      expect(repository.submit(target)).toEqual(saved);
      expect(repository.listPending()).toEqual([]);
    } finally {
      other.onModuleDestroy();
    }
  },
);

it('判定例外の後も未確定で、再試行できる', () => {
  const before = repository.submit(target);
  expect(() =>
    repository.decide('request', 'first', decision, () => {
      throw new ConflictException();
    }),
  ).toThrow(ConflictException);
  expect(repository.get('request', 'first')).toEqual(before);
  expect(
    repository.decide('request', 'first', decision, () => 'pending').decisions,
  ).toEqual([decision]);
});

it('同じDBを開いても異なるネットワークの対象を返さない', () => {
  repository.submit(target);
  repository.onModuleDestroy();
  vi.stubEnv('BITCOIN_NETWORK', 'mainnet');
  repository = new ApprovalRepository();
  expect(() => repository.submit(target)).toThrow(ConflictException);
  expect(() => repository.get('request', 'first')).toThrow(NotFoundException);
  expect(repository.listPending()).toEqual([]);
});

it.each([
  { wallet_id: 'another' },
  { requested_by: 'mallory' },
  { destination: 'other' },
  { amount_sats: 2 },
  { fee_rate_sat_vb: 2 },
])('差し替えで申請内容を変更できない %o', (change) => {
  const saved = repository.submit(target);
  expect(() => repository.submit({ ...next, ...change })).toThrow(
    ConflictException,
  );
  expect(repository.listPending()).toEqual([saved]);
});

it('別の申請IDまたは案IDによる判断を拒否する', () => {
  const saved = repository.submit(target);
  expect(() =>
    repository.decide('other', 'first', decision, () => 'pending'),
  ).toThrow(NotFoundException);
  expect(() =>
    repository.decide('request', 'other', decision, () => 'pending'),
  ).toThrow(NotFoundException);
  expect(repository.listPending()).toEqual([saved]);
});
