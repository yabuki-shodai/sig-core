import { Controller, Inject, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CreateWallet } from '../../services/create-wallet.js';
import { Roles } from '../../auth/auth.guard.js';

@Roles('wallet-admin')
@Controller('wallets')
export class CreateWalletHandler {
  constructor(@Inject(CreateWallet) private readonly service: CreateWallet) {}

  @Post()
  async register(@Res({ passthrough: true }) response: Response) {
    const { wallet, created } = await this.service.register();
    response.status(created ? 201 : 200);
    return wallet;
  }
}
