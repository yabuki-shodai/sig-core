import { ConflictException } from '@nestjs/common';
import { multisigAddress } from 'bitcoin';
import type { TransferPlan } from 'types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deriveWalletKeys } from '../../../signer-server/src/blockchain/bitcoin/keys.ts';
import { WalletRepository } from '../repositories/wallet-repository.ts';
import { WalletAddresses } from './wallet-addresses.ts';

const a = { id: 'a', ...deriveWalletKeys(Buffer.alloc(32, 1), 'testnet').keyInfo };
const b = { id: 'b', ...deriveWalletKeys(Buffer.alloc(32, 2), 'testnet').keyInfo };

function build(change: TransferPlan['change']): TransferPlan {
  return {
    id: 'plan',
    network: 'testnet',
    inputs: [
      {
        txid: 'a'.repeat(64),
        vout: 0,
        value_sats: 1100 + (change?.value_sats ?? 0),
        chain: 0,
        address_index: 0,
      },
    ],
    fee_sats: 100,
    change,
    psbt: 'cHNidP8=',
  };
}

describe('送金案のお釣り', () => {
  let repo: WalletRepository;
  let addresses: WalletAddresses;
  let id: string;
  let requestId: string;

  beforeEach(() => {
    vi.stubEnv('BITCOIN_NETWORK', 'testnet');
    vi.stubEnv('WALLET_DB_PATH', ':memory:');
    vi.stubEnv('SIGNER_A_ID', a.id);
    vi.stubEnv('SIGNER_B_ID', b.id);
    vi.stubEnv('SIGNER_A_TPUB', a.account_extended_public_key);
    vi.stubEnv('SIGNER_B_TPUB', b.account_extended_public_key);
    repo = new WalletRepository();
    addresses = new WalletAddresses(repo);
    id = repo.register(a, b, multisigAddress(a, b, 0, 0)).wallet.id;
    requestId = repo.createTransfer(id, 'admin', {
      destination: 'dest',
      amount_sats: 1000,
      fee_rate_sat_vb: 1,
    }).id;
  });

  afterEach(() => {
    repo.onModuleDestroy();
    vi.unstubAllEnvs();
  });

  it('お釣りがなければ採番しない', () => {
    expect(addresses.savePlan(id, requestId, 0, build).change).toBeNull();
    expect(repo.get(id).changes).toEqual([]);
  });

  it('単独発行の続きから採番し、再試行では保存済みの案を返す', () => {
    addresses.issueChange(id);
    const plan = addresses.savePlan(id, requestId, 1000, build);
    expect(plan.change).toEqual({
      address: multisigAddress(a, b, 1, 1),
      address_index: 1,
      value_sats: 1000,
    });
    const retry = vi.fn(build);
    expect(addresses.savePlan(id, requestId, 1000, retry)).toEqual(plan);
    expect(retry).not.toHaveBeenCalled();
    expect(repo.get(id).changes).toHaveLength(2);
  });

  it('送金案の保存失敗時は採番も巻き戻す', () => {
    expect(() =>
      addresses.savePlan(id, requestId, 1000, (change) => ({
        ...build(change),
        network: 'mainnet',
      })),
    ).toThrow(ConflictException);
    expect(repo.get(id).changes).toEqual([]);
    const plan = addresses.savePlan(id, requestId, 1000, build);
    expect(plan.change?.address_index).toBe(0);
  });
});
