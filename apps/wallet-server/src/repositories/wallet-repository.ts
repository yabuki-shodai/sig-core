import {
  ConflictException,
  Injectable,
  NotFoundException,
  type OnModuleDestroy,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type {
  TransferInput,
  TransferRequest,
} from '../dto/transfer-request.ts';
import type { WalletResponse } from '../dto/wallet-response.ts';
import type { KeyInfo, SigningResponse, SpendableInput, TransferPlan, TransferStatus } from 'types';

import { canTransitionTransfer } from '../services/transfer-states.ts';
import { bitcoinNetwork } from '../configs/bitcoin.ts';

const schema = (network: ReturnType<typeof bitcoinNetwork>) => `
  PRAGMA busy_timeout = 5000;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS wallets (
    id TEXT PRIMARY KEY, network TEXT NOT NULL CHECK(network='${network}'),
    signer_pair_id TEXT NOT NULL, threshold INTEGER NOT NULL CHECK(threshold=2),
    script_type TEXT NOT NULL CHECK(script_type='p2wsh'),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(network, signer_pair_id)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS transfer_requests (
    id TEXT PRIMARY KEY, wallet_id TEXT NOT NULL REFERENCES wallets(id),
    destination TEXT NOT NULL, amount_sats INTEGER NOT NULL CHECK(amount_sats>0),
    fee_rate_sat_vb INTEGER NOT NULL CHECK(fee_rate_sat_vb>0),
    requested_by TEXT NOT NULL, created_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
  ) STRICT;
  CREATE TABLE IF NOT EXISTS transfer_plans (
    request_id TEXT PRIMARY KEY REFERENCES transfer_requests(id),
    plan TEXT NOT NULL CHECK(json_valid(plan)),
    id TEXT GENERATED ALWAYS AS (json_extract(plan, '$.id')) UNIQUE NOT NULL,
    CHECK(json_extract(plan, '$.network') IS '${network}'),
    CHECK(json_array_length(plan, '$.inputs') IS NOT NULL AND json_array_length(plan, '$.inputs')>0)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS transfer_signatures (
    plan_id TEXT NOT NULL REFERENCES transfer_plans(id),
    slot TEXT NOT NULL CHECK(slot IN ('A','B')),
    response TEXT CHECK(response IS NULL OR json_valid(response)),
    signer_id TEXT GENERATED ALWAYS AS (json_extract(response, '$.signer_id')),
    PRIMARY KEY(plan_id,slot), UNIQUE(plan_id,signer_id)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS transfer_transactions (
    plan_id TEXT PRIMARY KEY REFERENCES transfer_plans(id),
    txid TEXT NOT NULL UNIQUE CHECK(length(txid)=64 AND txid NOT GLOB '*[^0-9a-f]*'),
    raw_tx TEXT NOT NULL CHECK(length(raw_tx)>0 AND length(raw_tx)%2=0 AND raw_tx NOT GLOB '*[^0-9a-f]*'),
    broadcast_at TEXT,
    confirmations INTEGER NOT NULL DEFAULT 0 CHECK(confirmations>=0)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS reserved_inputs (
    network TEXT NOT NULL CHECK(network='${network}'),
    txid TEXT NOT NULL CHECK(length(txid)=64 AND txid NOT GLOB '*[^0-9a-f]*'),
    vout INTEGER NOT NULL CHECK(vout BETWEEN 0 AND 4294967295),
    request_id TEXT NOT NULL REFERENCES transfer_plans(request_id),
    PRIMARY KEY(network, txid, vout)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS reserved_inputs_request ON reserved_inputs(request_id);
  CREATE TRIGGER IF NOT EXISTS release_rejected_inputs
  AFTER UPDATE OF status ON transfer_requests WHEN NEW.status='rejected'
  BEGIN
    DELETE FROM reserved_inputs WHERE request_id=NEW.id;
  END;

  -- 予約テーブル導入前の案を復元する。競合する既存案は起動時に検出する。
  INSERT INTO reserved_inputs(network, txid, vout, request_id)
  SELECT json_extract(p.plan, '$.network'), lower(json_extract(i.value, '$.txid')),
         json_extract(i.value, '$.vout'), p.request_id
  FROM transfer_plans p JOIN transfer_requests r ON r.id=p.request_id,
       json_each(p.plan, '$.inputs') i
  WHERE r.status!='rejected'
    AND NOT EXISTS (SELECT 1 FROM reserved_inputs WHERE request_id=p.request_id);
  CREATE TABLE IF NOT EXISTS wallet_signers (
    wallet_id TEXT NOT NULL REFERENCES wallets(id), slot TEXT NOT NULL CHECK(slot IN ('A','B')),
    signer_wallet_id TEXT NOT NULL, master_fingerprint TEXT NOT NULL,
    derivation_path TEXT NOT NULL, account_extended_public_key TEXT NOT NULL,
    PRIMARY KEY(wallet_id,slot), UNIQUE(wallet_id,signer_wallet_id),
    UNIQUE(wallet_id,account_extended_public_key)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS wallet_addresses (
    wallet_id TEXT NOT NULL REFERENCES wallets(id), chain INTEGER NOT NULL CHECK(chain IN (0,1)),
    address_index INTEGER NOT NULL, address TEXT NOT NULL UNIQUE,
    PRIMARY KEY(wallet_id,chain,address_index)
  ) STRICT;
`;

// 一覧と詳細は署名の有無だけを取得し、署名データを応答に含めない。
const transferQuery = `
  SELECT r.*, t.txid, t.broadcast_at, COALESCE(t.confirmations, 0) AS confirmations,
    CASE WHEN a.slot IS NULL THEN 'pending' WHEN a.response IS NULL THEN 'failed' ELSE 'signed' END AS slot_a,
    CASE WHEN b.slot IS NULL THEN 'pending' WHEN b.response IS NULL THEN 'failed' ELSE 'signed' END AS slot_b
  FROM transfer_requests r
  LEFT JOIN transfer_plans p ON p.request_id=r.id
  LEFT JOIN transfer_transactions t ON t.plan_id=p.id
  LEFT JOIN transfer_signatures a ON a.plan_id=p.id AND a.slot='A'
  LEFT JOIN transfer_signatures b ON b.plan_id=p.id AND b.slot='B'
`;

function withSignatures(row: Record<string, unknown>) {
  const { slot_a, slot_b, ...request } = row;
  return { ...request, signatures: { A: slot_a, B: slot_b } } as TransferRequest & {
    signatures: Record<'A' | 'B', 'pending' | 'failed' | 'signed'>;
    txid: string | null;
    broadcast_at: string | null;
    confirmations: number;
  };
}

@Injectable()
export class WalletRepository implements OnModuleDestroy {
  private database?: DatabaseSync;

  private get db() {
    if (!this.database) {
      const network = bitcoinNetwork();
      const path =
        network === 'mainnet'
          ? process.env.MAINNET_WALLET_DB_PATH || 'wallet-mainnet.sqlite'
          : process.env.WALLET_DB_PATH || 'wallet.sqlite';
      const db = new DatabaseSync(path);
      db.exec(schema(network));
      this.database = db;
    }
    return this.database;
  }

  onModuleDestroy() {
    this.database?.close();
  }

  createTransfer(walletId: string, username: string, input: TransferInput) {
    return this.db
      .prepare(
        `
      INSERT INTO transfer_requests
        (id, wallet_id, destination, amount_sats, fee_rate_sat_vb, requested_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *
    `,
      )
      .get(
        randomUUID(),
        walletId,
        input.destination,
        input.amount_sats,
        input.fee_rate_sat_vb,
        username,
        new Date().toISOString(),
      ) as TransferRequest;
  }

  listTransfers(walletId: string) {
    return this.db
      .prepare(transferQuery + ' WHERE r.wallet_id=? ORDER BY r.rowid DESC')
      .all(walletId)
      .map(withSignatures);
  }

  getTransfer(walletId: string, requestId: string) {
    const request = this.db
      .prepare(transferQuery + ' WHERE r.wallet_id=? AND r.id=?')
      .get(walletId, requestId);
    if (!request) throw new NotFoundException();
    return withSignatures(request);
  }

  getSignatures(planId: string) {
    const rows = this.db.prepare(
      'SELECT slot, response FROM transfer_signatures WHERE plan_id=? AND response IS NOT NULL',
    ).all(planId);
    const signatures: Partial<Record<'A' | 'B', SigningResponse>> = {};
    for (const row of rows) {
      if (row.slot === 'A' || row.slot === 'B')
        signatures[row.slot] = JSON.parse(String(row.response)) as SigningResponse;
    }
    return signatures;
  }

  saveSignature(requestId: string, planId: string, slot: 'A' | 'B', response: SigningResponse | null) {
    // 別の実行で署名が保存済みなら、遅れて届いた失敗通知で上書きしない。
    const result = this.db.prepare(`
      INSERT INTO transfer_signatures(plan_id, slot, response)
      SELECT p.id, ?, ? FROM transfer_plans p JOIN transfer_requests r ON r.id=p.request_id
      WHERE r.id=? AND p.id=? AND r.status='signing'
      ON CONFLICT(plan_id, slot) DO UPDATE SET response=COALESCE(transfer_signatures.response, excluded.response)
    `).run(slot, response && JSON.stringify(response), requestId, planId);
    if (!result.changes) throw new ConflictException('Transfer status changed');
  }

  getTransaction(planId: string) {
    return this.db
      .prepare('SELECT txid, raw_tx FROM transfer_transactions WHERE plan_id=?')
      .get(planId) as { txid: string; raw_tx: string } | undefined;
  }

  saveTransaction(
    walletId: string,
    requestId: string,
    planId: string,
    transaction: { txid: string; raw_tx: string },
  ) {
    const db = this.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      this.updateStatus(walletId, requestId, 'signing', 'signed');
      const result = db.prepare(`
        INSERT INTO transfer_transactions(plan_id, txid, raw_tx)
        SELECT p.id, ?, ? FROM transfer_plans p
        WHERE p.id=? AND p.request_id=? AND (
          SELECT count(*) FROM transfer_signatures WHERE plan_id=p.id AND response IS NOT NULL
        )=2
      `).run(transaction.txid, transaction.raw_tx, planId, requestId);
      if (!result.changes) throw new ConflictException('Missing signed plan');
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  recordBroadcast(
    walletId: string,
    requestId: string,
    planId: string,
    txid: string,
  ) {
    const db = this.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      // 送信応答より先に照会で受理が判明した場合も、最初の確認日時を維持する。
      const current = this.getTransfer(walletId, requestId);
      if (current.txid !== txid) throw new ConflictException('Transaction mismatch');
      if (current.status === 'broadcast' || current.status === 'confirmed') {
        db.exec('COMMIT');
        return;
      }
      if (current.status !== 'broadcasting' && current.status !== 'broadcast_unknown')
        throw new ConflictException('Unexpected transaction status');
      this.updateStatus(walletId, requestId, current.status, 'broadcast');
      const result = db.prepare(`
        UPDATE transfer_transactions SET broadcast_at=?
        WHERE plan_id=? AND broadcast_at IS NULL
          AND plan_id=(SELECT id FROM transfer_plans WHERE request_id=?)
      `).run(new Date().toISOString(), planId, requestId);
      if (!result.changes) throw new ConflictException('Missing broadcast transaction');
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  recordRefresh(
    walletId: string,
    requestId: string,
    txid: string,
    previous: { status: TransferStatus; confirmations: number },
    result: number | 'failed',
  ) {
    const db = this.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      const current = this.getTransfer(walletId, requestId);
      if (current.txid !== txid) throw new ConflictException('Transaction mismatch');
      // 別の照会が更新した状態や承認数を遅れて届いた結果で上書きしない。
      if (current.status !== previous.status || current.confirmations !== previous.confirmations) {
        db.exec('COMMIT');
        return;
      }
      const next = result === 'failed' ? 'failed' : result > 0 ? 'confirmed' : 'broadcast';
      if (current.status !== next)
        this.transitionTransfer(walletId, requestId, current.status, next);

      db.prepare(`
        UPDATE transfer_transactions SET broadcast_at=COALESCE(broadcast_at, ?), confirmations=?
        WHERE txid=?
      `).run(result === 'failed' ? null : new Date().toISOString(), result === 'failed' ? 0 : result, txid);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  getTransferPlan(walletId: string, requestId: string): TransferPlan | null {
    const row = this.db
      .prepare(
        `SELECT p.plan FROM transfer_plans p
         JOIN transfer_requests r ON r.id=p.request_id
         WHERE r.wallet_id=? AND r.id=?`,
      )
      .get(walletId, requestId);
    return row ? (JSON.parse(String(row.plan)) as TransferPlan) : null;
  }

  unreservedInputs(inputs: SpendableInput[]) {
    const reserved = this.db.prepare(
      'SELECT 1 FROM reserved_inputs WHERE network=? AND txid=? AND vout=?',
    );
    const network = bitcoinNetwork();
    return inputs.filter(
      ({ txid, vout }) => !reserved.get(network, txid.toLowerCase(), vout),
    );
  }

  saveTransferPlan(
    walletId: string,
    requestId: string,
    build: () => TransferPlan,
  ) {
    const db = this.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      this.updateStatus(walletId, requestId, 'pending', 'prepared');
      const plan = build();
      if (plan.network !== bitcoinNetwork())
        throw new ConflictException('Network mismatch');
      db.prepare('INSERT INTO transfer_plans(request_id, plan) VALUES(?, ?)').run(
        requestId,
        JSON.stringify(plan),
      );
      const reserve = db.prepare(
        `INSERT INTO reserved_inputs(network, txid, vout, request_id)
         VALUES(?, ?, ?, ?) ON CONFLICT(network, txid, vout) DO NOTHING`,
      );
      for (const { txid, vout } of plan.inputs) {
        const result = reserve.run(plan.network, txid.toLowerCase(), vout, requestId);
        if (!result.changes) throw new ConflictException('Input already reserved');
      }
      db.exec('COMMIT');
      return plan;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  transitionTransfer(
    walletId: string,
    requestId: string,
    from: TransferStatus,
    to: TransferStatus,
  ) {
    // 送金案と確定取引はそれぞれの保存処理で状態も更新する。
    if (to === 'prepared' || to === 'signed' || !canTransitionTransfer(from, to))
      throw new ConflictException('Invalid transfer transition');
    this.updateStatus(walletId, requestId, from, to);
  }

  private updateStatus(
    walletId: string,
    requestId: string,
    from: TransferStatus,
    to: TransferStatus,
  ) {
    const result = this.db
      .prepare(
        'UPDATE transfer_requests SET status=? WHERE wallet_id=? AND id=? AND status=?',
      )
      .run(to, walletId, requestId, from);
    if (!result.changes) throw new ConflictException('Transfer status changed');
  }

  private readWallet(id: string) {
    const wallet = this.db
      .prepare(
        `
      SELECT w.id, w.network, w.threshold, 2 AS signer_count, a.address AS first_receive_address
      FROM wallets w LEFT JOIN wallet_addresses a
        ON a.wallet_id=w.id AND a.chain=0 AND a.address_index=0
      WHERE w.id=? AND w.network=?
    `,
      )
      .get(id, bitcoinNetwork());
    if (!wallet) throw new NotFoundException();
    return wallet as WalletResponse;
  }

  get(id: string) {
    const wallet = this.readWallet(id);
    const [a, b] = this.db
      .prepare(
        `
      SELECT signer_wallet_id AS id, master_fingerprint, derivation_path,
             account_extended_public_key, w.network
      FROM wallet_signers s JOIN wallets w ON w.id=s.wallet_id
      WHERE s.wallet_id=? ORDER BY s.slot
    `,
      )
      .all(id) as unknown as KeyInfo[];
    const changes = this.db
      .prepare(
        'SELECT address_index, address FROM wallet_addresses WHERE wallet_id=? AND chain=1 ORDER BY address_index',
      )
      .all(id) as { address_index: number; address: string }[];
    return { wallet, a, b, changes };
  }

  // 同時に発行された場合も、採番と保存を同じ書き込みトランザクションで行う。
  addChangeAddress(id: string, derive: (index: number) => string) {
    const db = this.db;
    // 送金案の作成中は、入力予約と同じトランザクションで採番する。
    const standalone = !db.isTransaction;
    if (standalone) db.exec('BEGIN IMMEDIATE');
    try {
      const row = db
        .prepare(
          'SELECT COALESCE(MAX(address_index), -1) + 1 AS next FROM wallet_addresses WHERE wallet_id=? AND chain=1',
        )
        .get(id);
      const index = Number(row?.next);
      const address = derive(index);
      db.prepare(
        'INSERT INTO wallet_addresses(wallet_id, chain, address_index, address) VALUES(?,1,?,?)',
      ).run(id, index, address);
      if (standalone) db.exec('COMMIT');
      return { chain: 1 as const, address_index: index, address };
    } catch (error) {
      if (standalone) db.exec('ROLLBACK');
      throw error;
    }
  }

  findPair() {
    return this.db
      .prepare(
        "SELECT id FROM wallets WHERE network=? AND signer_pair_id='A+B'",
      )
      .get(bitcoinNetwork());
  }

  register(a: KeyInfo, b: KeyInfo, address: string) {
    const db = this.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      // The single configured pair is fixed, even if an operator changes an endpoint or ID.
      const existing = this.findPair();
      const id = existing ? String(existing.id) : randomUUID();
      if (!existing) {
        db.prepare(
          "INSERT INTO wallets(id,network,signer_pair_id,threshold,script_type) VALUES(?,?,'A+B',2,'p2wsh')",
        ).run(id, bitcoinNetwork());
        db.prepare('INSERT INTO wallet_addresses VALUES(?,0,0,?)').run(
          id,
          address,
        );
      }
      for (const [slot, key] of [
        ['A', a],
        ['B', b],
      ] as const) {
        const values = [
          id,
          slot,
          key.id,
          key.master_fingerprint,
          key.derivation_path,
          key.account_extended_public_key,
        ];
        if (!existing) {
          db.prepare('INSERT INTO wallet_signers VALUES(?,?,?,?,?,?)').run(
            ...values,
          );
        } else if (
          !db
            .prepare(
              `SELECT 1 FROM wallet_signers WHERE wallet_id=? AND slot=?
          AND signer_wallet_id=? AND master_fingerprint=? AND derivation_path=? AND account_extended_public_key=?`,
            )
            .get(...values)
        ) {
          throw new ConflictException('Signer changed');
        }
      }
      const wallet = this.readWallet(id);
      if (wallet.first_receive_address !== address)
        throw new ConflictException('Address mismatch');
      db.exec('COMMIT');
      return { created: !existing, wallet };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
}
