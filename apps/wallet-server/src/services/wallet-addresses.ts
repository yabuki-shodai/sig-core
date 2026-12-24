import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { multisigAddress } from 'bitcoin';
import type { TransferPlan } from 'types';
import { WalletRepository } from '../repositories/wallet-repository.ts';
import { firstAddress } from './first-address.ts';

@Injectable()
export class WalletAddresses {
  constructor(
    @Inject(WalletRepository) private readonly repository: WalletRepository,
  ) {}

  findPair() {
    return this.repository.findPair();
  }

  // 公開鍵から再現できたアドレスだけを照会対象にする。
  read(id: string) {
    const { wallet, changes } = this.verified(id);
    return { wallet, changes };
  }

  issueChange(id: string) {
    const { a, b } = this.verified(id);
    return this.repository.addChangeAddress(id, (index) =>
      multisigAddress(a, b, 1, index),
    );
  }

  savePlan(
    id: string,
    requestId: string,
    changeSats: number,
    build: (change: TransferPlan['change']) => TransferPlan,
  ) {
    const existing = this.repository.getTransferPlan(id, requestId);
    if (existing) return existing;
    if (!Number.isSafeInteger(changeSats) || changeSats < 0)
      throw new ConflictException('Invalid change amount');

    return this.repository.saveTransferPlan(id, requestId, () => {
      if (changeSats === 0) return { ...build(null), change: null };
      const { address, address_index } = this.issueChange(id);
      const change = { address, address_index, value_sats: changeSats };
      return { ...build(change), change };
    });
  }

  private verified(id: string) {
    const data = this.repository.get(id);
    const { wallet, a, b, changes } = data;
    if (!a || !b || firstAddress(a, b) !== wallet.first_receive_address) {
      throw new ConflictException('Address mismatch');
    }
    for (const [index, change] of changes.entries()) {
      if (
        change.address_index !== index ||
        change.address !== multisigAddress(a, b, 1, index)
      ) {
        throw new ConflictException('Change address mismatch');
      }
    }
    return data;
  }
}
