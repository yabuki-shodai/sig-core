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
import type { KeyInfo } from 'types';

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
      .prepare(
        'SELECT * FROM transfer_requests WHERE wallet_id=? ORDER BY rowid DESC',
      )
      .all(walletId) as TransferRequest[];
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
    db.exec('BEGIN IMMEDIATE');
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
      db.exec('COMMIT');
      return { chain: 1 as const, address_index: index, address };
    } catch (error) {
      db.exec('ROLLBACK');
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
