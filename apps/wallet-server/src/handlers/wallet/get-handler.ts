import { readActivity } from '../../clients/esplora.js';
import { Controller, Get, Inject, Param, Query, Header } from '@nestjs/common';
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

  @Get(':id/activity')
  @Header('Cache-Control', 'no-store')
  activity(@Param('id') id: string, @Query('after') after?: string) {
    return readActivity(this.service.get(id).first_receive_address, after);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.service.get(id);
  }
}
