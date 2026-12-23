import { Controller, Get, Inject, Param, Query, Header } from '@nestjs/common';
import { GetWallet } from '../../services/get-wallet.ts';
import { Roles } from '../../auth/auth.guard.ts';

@Roles('wallet-reader', 'wallet-admin')
@Controller('wallets')
export class GetWalletHandler {
  constructor(@Inject(GetWallet) private readonly service: GetWallet) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Get(':id/balance')
  @Header('Cache-Control', 'no-store')
  balance(@Param('id') id: string) {
    return this.service.balance(id);
  }

  @Get(':id/transactions')
  @Header('Cache-Control', 'no-store')
  transactions(@Param('id') id: string, @Query('after') after?: string) {
    return this.service.transactions(id, after);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.service.get(id);
  }
}
