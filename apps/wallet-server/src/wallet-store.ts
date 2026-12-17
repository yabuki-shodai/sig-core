import {
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  type OnModuleDestroy,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { testnetAddress } from 'bitcoin';
import type { KeyInfo } from 'types';

function verifySigner(slot: 'A' | 'B', key: KeyInfo) {
  const id = process.env[`SIGNER_${slot}_ID`];
  const tpub = process.env[`SIGNER_${slot}_TPUB`];
  if (!id || !tpub) {
    throw new ServiceUnavailableException(`Signer ${slot} not configured`);
  }
  if (key?.id !== id || key.account_extended_public_key !== tpub) {
    throw new ConflictException(`Signer ${slot} does not match configuration`);
  }
}

function firstAddress(a: KeyInfo, b: KeyInfo) {
  verifySigner('A', a);
  verifySigner('B', b);
  try {
    return testnetAddress(a, b, 0, 0);
  } catch {
    throw new ConflictException('Invalid signer pair');
  }
}

const schema = `
  PRAGMA busy_timeout = 5000;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS wallets (
    id TEXT PRIMARY KEY, network TEXT NOT NULL CHECK(network='testnet'),
    signer_pair_id TEXT NOT NULL, threshold INTEGER NOT NULL CHECK(threshold=2),
    script_type TEXT NOT NULL CHECK(script_type='p2wsh'),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(network, signer_pair_id)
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
export class WalletStore implements OnModuleDestroy {
  private database?: DatabaseSync;

  private get db() {
    if (!this.database) {
      const db = new DatabaseSync(
        process.env.WALLET_DB_PATH || 'wallet.sqlite',
      );
      db.exec(schema);
      this.database = db;
    }
    return this.database;
  }

  onModuleDestroy() {
    this.database?.close();
  }

  private readWallet(id: string) {
    const wallet = this.db
      .prepare(
        `
      SELECT w.id, w.network, w.threshold, 2 AS signer_count, a.address AS first_receive_address
      FROM wallets w LEFT JOIN wallet_addresses a
        ON a.wallet_id=w.id AND a.chain=0 AND a.address_index=0
      WHERE w.id=?
    `,
      )
      .get(id);
    if (!wallet) throw new NotFoundException();
    return wallet;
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
    if (!a || !b || firstAddress(a, b) !== wallet.first_receive_address) {
      throw new ConflictException('Address mismatch');
    }
    return wallet;
  }

  register(a: KeyInfo, b: KeyInfo) {
    const address = firstAddress(a, b);
    const db = this.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      // The single configured pair is fixed, even if an operator changes an endpoint or ID.
      const existing = db
        .prepare(
          "SELECT id FROM wallets WHERE network='testnet' AND signer_pair_id='A+B'",
        )
        .get();
      const id = existing ? String(existing.id) : randomUUID();
      if (!existing) {
        db.prepare(
          "INSERT INTO wallets(id,network,signer_pair_id,threshold,script_type) VALUES(?,'testnet','A+B',2,'p2wsh')",
        ).run(id);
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
