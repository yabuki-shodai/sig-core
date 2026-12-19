import { Controller, Headers, Inject, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CreateWallet } from '../../services/create-wallet.js';
import { requireAdmin } from './authorization.js';

@Controller('wallets')
export class CreateWalletHandler {
  constructor(@Inject(CreateWallet) private readonly service: CreateWallet) {}

  @Post()
  async register(
    @Headers('authorization') auth: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    requireAdmin(auth);
    const { wallet, created } = await this.service.register();
    response.status(created ? 201 : 200);
    return wallet;
  }
}
