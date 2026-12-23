import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Inject,
  Param,
  Post,
} from '@nestjs/common';
import { CurrentUser, type Principal, Roles } from '../../auth/auth.guard.ts';
import type { TransferInput } from '../../dto/transfer-request.ts';
import { TransferRequests } from '../../services/transfer-requests.ts';

@Controller('wallets/:id/transfer-requests')
export class TransferRequestHandler {
  constructor(
    @Inject(TransferRequests) private readonly service: TransferRequests,
  ) {}

  @Get()
  @Roles('wallet-reader', 'wallet-admin')
  @Header('Cache-Control', 'no-store')
  list(@Param('id') id: string) {
    return this.service.list(id);
  }

  @Post()
  @Roles('wallet-admin')
  create(
    @Param('id') id: string,
    @Headers('x-bitcoin-network') network: string | undefined,
    @CurrentUser() user: Principal,
    @Body() input: TransferInput,
  ) {
    return this.service.create(id, network, user.username, input);
  }
}
