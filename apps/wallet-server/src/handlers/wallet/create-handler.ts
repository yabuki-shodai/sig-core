import {
  ConflictException,
  Headers,
  Controller,
  Inject,
  Post,
  Res,
} from '@nestjs/common';
import { bitcoinNetwork } from '../../configs/bitcoin.js';
import type { Response } from 'express';
import { CreateWallet } from '../../services/create-wallet.js';
import { Roles } from '../../auth/auth.guard.js';

@Roles('wallet-admin')
@Controller('wallets')
export class CreateWalletHandler {
  constructor(@Inject(CreateWallet) private readonly service: CreateWallet) {}

  @Post()
  async register(
    @Res({ passthrough: true }) response: Response,
    @Headers('x-bitcoin-network') requested?: string,
  ) {
    if ((requested ?? 'testnet') !== bitcoinNetwork()) {
      throw new ConflictException('Bitcoin network mismatch');
    }
    const { wallet, created } = await this.service.register();
    response.status(created ? 201 : 200);
    return wallet;
  }
}
