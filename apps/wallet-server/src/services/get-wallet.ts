import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { WalletRepository } from '../repositories/wallet-repository.ts';
import { firstAddress } from './first-address.ts';

@Injectable()
export class GetWallet {
  constructor(
    @Inject(WalletRepository) private readonly repository: WalletRepository,
  ) {}

  get(id: string) {
    const { wallet, a, b } = this.repository.get(id);
    if (!a || !b || firstAddress(a, b) !== wallet.first_receive_address) {
      throw new ConflictException('Address mismatch');
    }
    return wallet;
  }

  list() {
    const pair = this.repository.findPair();
    return pair ? [this.get(String(pair.id))] : [];
  }
}
