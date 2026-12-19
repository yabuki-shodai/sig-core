import { Controller, Get, Headers, Inject, Param } from '@nestjs/common';
import { GetWallet } from '../../services/get-wallet.js';
import { requireRead } from './authorization.js';

@Controller('wallets')
export class GetWalletHandler {
  constructor(@Inject(GetWallet) private readonly service: GetWallet) {}

  @Get()
  list(@Headers('authorization') auth: string | undefined) {
    requireRead(auth);
    return this.service.list();
  }

  @Get(':id')
  get(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
  ) {
    requireRead(auth);
    return this.service.get(id);
  }
}
