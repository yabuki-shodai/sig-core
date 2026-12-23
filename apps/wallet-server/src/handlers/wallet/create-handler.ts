import {
  ConflictException,
  Headers,
  Controller,
  Inject,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import { bitcoinNetwork } from '../../configs/bitcoin.ts';
import type { Response } from 'express';
import { WalletAddresses } from '../../services/wallet-addresses.ts';
import { CreateWallet } from '../../services/create-wallet.ts';
import { Roles } from '../../auth/auth.guard.ts';

@Roles('wallet-admin')
@Controller('wallets')
export class CreateWalletHandler {
  constructor(
    @Inject(CreateWallet) private readonly service: CreateWallet,
    @Inject(WalletAddresses) private readonly addresses: WalletAddresses,
  ) {}

  @Post(':id/change-addresses')
  issueChange(
    @Param('id') id: string,
    @Headers('x-bitcoin-network') requested?: string,
  ) {
    this.checkNetwork(requested);
    return this.addresses.issueChange(id);
  }

  private checkNetwork(requested?: string) {
    if ((requested ?? 'testnet') !== bitcoinNetwork()) {
      throw new ConflictException('Bitcoin network mismatch');
    }
  }

  @Post()
  async register(
    @Res({ passthrough: true }) response: Response,
    @Headers('x-bitcoin-network') requested?: string,
  ) {
    this.checkNetwork(requested);
    const { wallet, created } = await this.service.register();
    response.status(created ? 201 : 200);
    return wallet;
  }
}
