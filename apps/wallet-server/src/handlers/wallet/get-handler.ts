import { Controller, Get, Inject, Param } from '@nestjs/common';
import { GetWallet } from '../../services/get-wallet.js';
import { Roles } from '../../auth/auth.guard.js';

@Roles('wallet-reader', 'wallet-admin')
@Controller('wallets')
export class GetWalletHandler {
  constructor(@Inject(GetWallet) private readonly service: GetWallet) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.service.get(id);
  }
}
