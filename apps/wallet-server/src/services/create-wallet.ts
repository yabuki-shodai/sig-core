import { Inject, Injectable } from '@nestjs/common';
import { SignerClient } from '../clients/signer-client.js';
import { WalletRepository } from '../repositories/wallet-repository.js';
import { firstAddress } from './first-address.js';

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
