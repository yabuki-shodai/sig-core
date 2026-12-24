import {
  ConflictException,
  Injectable,
  NotFoundException,
  type OnModuleDestroy,
} from '@nestjs/common';
import { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import type { ApprovalDecision, ApprovalRecord, ApprovalTarget } from 'types';

const schema = `
  PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS approvals (
    target TEXT NOT NULL CHECK(json_valid(target)),
    plan_id TEXT GENERATED ALWAYS AS (json_extract(target,'$.plan.id')) UNIQUE NOT NULL,
    request_id TEXT GENERATED ALWAYS AS (json_extract(target,'$.request_id')) NOT NULL,
    network TEXT GENERATED ALWAYS AS (json_extract(target,'$.plan.network')) NOT NULL,
    active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
    decisions TEXT NOT NULL DEFAULT '[]' CHECK(json_type(decisions)='array')
  ) STRICT;
  CREATE UNIQUE INDEX IF NOT EXISTS current_approval ON approvals(network,request_id) WHERE active=1;
`;

function readRecord(row: Record<string, unknown>): ApprovalRecord {
  return {
    ...JSON.parse(String(row.target)),
    status: row.status,
    decisions: JSON.parse(String(row.decisions)),
  };
}

@Injectable()
export class ApprovalRepository implements OnModuleDestroy {
  private readonly network = process.env.BITCOIN_NETWORK ?? 'testnet';
  private readonly db: DatabaseSync;

  constructor() {
    if (this.network !== 'testnet' && this.network !== 'mainnet')
      throw new Error('Invalid BITCOIN_NETWORK');
    this.db = new DatabaseSync(
      process.env.APPROVAL_DB_PATH || 'approval.sqlite',
    );
    this.db.exec(schema);
  }

  onModuleDestroy() {
    this.db.close();
  }

  private transaction<T>(work: () => T) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  submit(target: ApprovalTarget) {
    if (target.plan.network !== this.network) throw new ConflictException();
    return this.transaction(() => {
      const existing = this.db
        .prepare('SELECT * FROM approvals WHERE plan_id=?')
        .get(target.plan.id);
      if (existing) {
        if (
          !existing.active ||
          !isDeepStrictEqual(JSON.parse(String(existing.target)), target)
        )
          throw new ConflictException();
        return readRecord(existing);
      }
      const current = this.db
        .prepare(
          'SELECT * FROM approvals WHERE network=? AND request_id=? AND active=1',
        )
        .get(this.network, target.request_id);
      if (current) {
        const previous = readRecord(current);
        if (
          previous.status !== 'pending' ||
          previous.wallet_id !== target.wallet_id ||
          previous.requested_by !== target.requested_by ||
          previous.destination !== target.destination ||
          previous.amount_sats !== target.amount_sats ||
          previous.fee_rate_sat_vb !== target.fee_rate_sat_vb
        )
          throw new ConflictException();
      }
      // 差し替え前の案も保持し、遅延した再送で復活させない。
      this.db
        .prepare(
          'UPDATE approvals SET active=0 WHERE network=? AND request_id=? AND active=1',
        )
        .run(this.network, target.request_id);
      this.db
        .prepare('INSERT INTO approvals(target) VALUES (?)')
        .run(JSON.stringify(target));
      return this.get(target.request_id, target.plan.id);
    });
  }

  get(requestId: string, planId: string) {
    const row = this.db
      .prepare(
        'SELECT * FROM approvals WHERE network=? AND request_id=? AND plan_id=? AND active=1',
      )
      .get(this.network, requestId, planId);
    if (!row) throw new NotFoundException();
    return readRecord(row);
  }

  listPending() {
    return this.db
      .prepare(
        "SELECT * FROM approvals WHERE network=? AND status='pending' AND active=1 ORDER BY rowid",
      )
      .all(this.network)
      .map(readRecord);
  }

  decide(
    requestId: string,
    planId: string,
    decision: ApprovalDecision,
    resolveStatus: (record: ApprovalRecord) => ApprovalRecord['status'],
  ) {
    return this.transaction(() => {
      const current = this.get(requestId, planId);
      if (current.status !== 'pending') throw new ConflictException();
      const status = resolveStatus(current);
      this.db
        .prepare(
          `UPDATE approvals SET status=?, decisions=json_insert(decisions,'$[#]',json(?)) WHERE plan_id=?`,
        )
        .run(status, JSON.stringify(decision), planId);
      return this.get(requestId, planId);
    });
  }
}
