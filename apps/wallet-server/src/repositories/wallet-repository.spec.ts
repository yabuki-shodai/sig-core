import { ConflictException, NotFoundException } from '@nestjs/common';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { TransferPlan } from 'types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WalletRepository } from './wallet-repository.ts';

const plan: TransferPlan = {
  id: 'plan-1',
  network: 'testnet',
  inputs: [
    {
      txid: 'a'.repeat(64),
      vout: 0,
      value_sats: 2100,
      chain: 0,
      address_index: 0,
    },
  ],
  fee_sats: 100,
  change: { address: 'change', address_index: 0, value_sats: 1000 },
  psbt: 'cHNidP8=',
};

describe('送金申請の保存', () => {
  let dir: string;
  let repo: WalletRepository;
  let other: WalletRepository;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'transfer-'));
    const path = join(dir, 'wallet.sqlite');
    vi.stubEnv('BITCOIN_NETWORK', 'testnet');
    vi.stubEnv('WALLET_DB_PATH', path);
    const db = new DatabaseSync(path);
    db.exec(`
      CREATE TABLE wallets (
        id TEXT PRIMARY KEY, network TEXT NOT NULL, signer_pair_id TEXT NOT NULL,
        threshold INTEGER NOT NULL, script_type TEXT NOT NULL, created_at TEXT NOT NULL
      ) STRICT;
      CREATE TABLE transfer_requests (
        id TEXT PRIMARY KEY, wallet_id TEXT NOT NULL REFERENCES wallets(id),
        destination TEXT NOT NULL, amount_sats INTEGER NOT NULL,
        fee_rate_sat_vb INTEGER NOT NULL, requested_by TEXT NOT NULL,
        created_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending'
      ) STRICT;
      INSERT INTO wallets VALUES ('w','testnet','A+B',2,'p2wsh',CURRENT_TIMESTAMP);
      INSERT INTO transfer_requests VALUES ('r','w','dest',1000,1,'admin',CURRENT_TIMESTAMP,'pending');
    `);
    db.close();
    repo = new WalletRepository();
    other = new WalletRepository();
  });

  afterEach(() => {
    repo.onModuleDestroy();
    other.onModuleDestroy();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true });
  });

  it('既存のウォレットと申請を残し、別接続で保存済みの案を読める', () => {
    expect(repo.findPair()).toEqual({ id: 'w' });
    expect(repo.getTransfer('w', 'r')).toMatchObject({
      status: 'pending',
      destination: 'dest',
      amount_sats: 1000,
    });
    expect(repo.getTransferPlan('w', 'r')).toBeNull();
    repo.saveTransferPlan('w', 'r', () => plan);
    expect(other.getTransfer('w', 'r').status).toBe('prepared');
    expect(other.getTransferPlan('w', 'r')).toEqual(plan);
    expect(other.getTransferPlan('other', 'r')).toBeNull();
    expect(() => other.getTransfer('other', 'r')).toThrow(NotFoundException);
  });

  it('同じ状態を読んだ二つの接続の一方だけが更新できる', () => {
    repo.saveTransferPlan('w', 'r', () => plan);
    const before = other.getTransfer('w', 'r').status;
    repo.transitionTransfer('w', 'r', 'prepared', 'awaiting_approval');
    expect(() =>
      other.transitionTransfer('w', 'r', before, 'awaiting_approval'),
    ).toThrow(ConflictException);
    expect(() =>
      other.saveTransferPlan('w', 'r', () => ({ ...plan, id: 'second' })),
    ).toThrow(ConflictException);
    expect(other.getTransferPlan('w', 'r')).toEqual(plan);
  });

  it('保存が失敗すると申請状態も戻る', () => {
    expect(() =>
      repo.saveTransferPlan('w', 'r', () => ({ ...plan, network: 'mainnet' })),
    ).toThrow(ConflictException);
    expect(repo.getTransfer('w', 'r').status).toBe('pending');
    expect(repo.getTransferPlan('w', 'r')).toBeNull();
    repo.saveTransferPlan('w', 'r', () => plan);
    expect(repo.getTransferPlan('w', 'r')).toEqual(plan);
  });

  it('送金案なしの遷移や承認前の署名を拒否する', () => {
    expect(() =>
      repo.transitionTransfer('w', 'r', 'pending', 'prepared'),
    ).toThrow(ConflictException);
    repo.saveTransferPlan('w', 'r', () => plan);
    expect(() =>
      repo.transitionTransfer('w', 'r', 'prepared', 'signing'),
    ).toThrow(ConflictException);
    expect(repo.getTransfer('w', 'r').status).toBe('prepared');
  });

  it('同じ出力を予約できず、先に確保した別の出力も巻き戻す', () => {
    const second = other.createTransfer('w', 'admin', repo.getTransfer('w', 'r'));
    const input = plan.inputs[0];
    const free = { ...input, vout: 1 };
    const duplicate = { ...input, txid: input.txid.toUpperCase() };
    expect(other.unreservedInputs([duplicate])).toEqual([duplicate]);
    repo.saveTransferPlan('w', 'r', () => plan);
    expect(() =>
      other.saveTransferPlan('w', second.id, () => ({
        ...plan,
        id: 'plan-2',
        inputs: [free, duplicate],
      })),
    ).toThrow(ConflictException);
    expect(other.getTransfer('w', second.id).status).toBe('pending');
    expect(other.getTransferPlan('w', second.id)).toBeNull();
    expect(repo.unreservedInputs([free, duplicate])).toEqual([free]);
  });

  it('却下した申請の入力だけを解放して再利用できる', () => {
    const second = repo.createTransfer('w', 'admin', repo.getTransfer('w', 'r'));
    repo.saveTransferPlan('w', 'r', () => plan);
    repo.transitionTransfer('w', 'r', 'prepared', 'awaiting_approval');
    expect(repo.unreservedInputs(plan.inputs)).toEqual([]);
    repo.transitionTransfer('w', 'r', 'awaiting_approval', 'rejected');
    expect(other.unreservedInputs(plan.inputs)).toEqual(plan.inputs);
    other.saveTransferPlan('w', second.id, () => ({ ...plan, id: 'plan-2' }));
    expect(repo.unreservedInputs(plan.inputs)).toEqual([]);
  });

  it('送信結果不明や確定失敗では別接続からも再利用できない', () => {
    repo.saveTransferPlan('w', 'r', () => plan);
    repo.transitionTransfer('w', 'r', 'prepared', 'awaiting_approval');
    repo.transitionTransfer('w', 'r', 'awaiting_approval', 'approved');
    repo.transitionTransfer('w', 'r', 'approved', 'signing');
    const transaction = { txid: 'b'.repeat(64), raw_tx: '0100' };
    expect(() => repo.saveTransaction('w', 'r', plan.id, transaction)).toThrow(ConflictException);
    expect(repo.getTransfer('w', 'r').status).toBe('signing');
    expect(repo.getTransaction(plan.id)).toBeUndefined();
    for (const slot of ['A', 'B'] as const) {
      repo.saveSignature('r', plan.id, slot, {
        request_id: 'r', plan_id: plan.id, signer_id: slot, signatures: [],
      });
    }
    repo.saveTransaction('w', 'r', plan.id, transaction);
    expect(other.getTransaction(plan.id)).toEqual(transaction);
    expect(() => other.saveTransaction('w', 'r', plan.id, transaction)).toThrow(ConflictException);
    repo.transitionTransfer('w', 'r', 'signed', 'broadcasting');
    repo.transitionTransfer('w', 'r', 'broadcasting', 'broadcast_unknown');
    expect(other.unreservedInputs(plan.inputs)).toEqual([]);
    repo.transitionTransfer('w', 'r', 'broadcast_unknown', 'failed');
    expect(other.unreservedInputs(plan.inputs)).toEqual([]);
  });

  it('予約テーブル導入前の送金案は再起動時に全入力を予約する', () => {
    const db = new DatabaseSync(join(dir, 'wallet.sqlite'));
    db.exec(`
      CREATE TABLE transfer_plans (request_id TEXT PRIMARY KEY, plan TEXT NOT NULL) STRICT;
      UPDATE transfer_requests SET status='prepared' WHERE id='r';
    `);
    const inputs = [plan.inputs[0], { ...plan.inputs[0], vout: 1 }];
    db.prepare("INSERT INTO transfer_plans VALUES('r', ?)").run(
      JSON.stringify({ ...plan, inputs }),
    );
    db.close();
    expect(repo.unreservedInputs(inputs)).toEqual([]);
    expect(other.unreservedInputs(inputs)).toEqual([]);
  });
});
