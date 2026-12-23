import { Inject, Injectable } from '@nestjs/common';
import { SignerClient } from '../clients/signer-client.ts';
import { WalletRepository } from '../repositories/wallet-repository.ts';
import { firstAddress } from './first-address.ts';

@Injectable()
export class CreateWallet {
  constructor(
    @Inject(SignerClient) private readonly signers: SignerClient,
    @Inject(WalletRepository) private readonly repository: WalletRepository,
  ) {}

  async register() {
    const [a, b] = await Promise.all([
      this.signers.read('A'),
      this.signers.read('B'),
    ]);
    return this.repository.register(a, b, firstAddress(a, b));
  }
}
