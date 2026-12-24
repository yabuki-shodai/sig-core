import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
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

  @Get(':requestId')
  @Roles('wallet-reader', 'wallet-admin')
  @Header('Cache-Control', 'no-store')
  detail(@Param('id') id: string, @Param('requestId') requestId: string) {
    return this.service.detail(id, requestId);
  }

  @Post(':requestId/prepare')
  @Roles('wallet-admin')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  prepare(
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Headers('x-bitcoin-network') network: string | undefined,
  ) {
    return this.service.prepare(id, requestId, network);
  }

  @Post(':requestId/submit')
  @Roles('wallet-admin')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  submit(
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Headers('x-bitcoin-network') network: string | undefined,
  ) {
    return this.service.submit(id, requestId, network);
  }

  @Post(':requestId/sync')
  @Roles('wallet-admin')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  sync(
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Headers('x-bitcoin-network') network: string | undefined,
  ) {
    return this.service.sync(id, requestId, network);
  }

  @Post(':requestId/sign')
  @Roles('wallet-admin')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  sign(
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Headers('x-bitcoin-network') network: string | undefined,
  ) {
    return this.service.sign(id, requestId, network);
  }

  @Post(':requestId/broadcast')
  @Roles('wallet-admin')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  broadcast(
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Headers('x-bitcoin-network') network: string | undefined,
    @Body() body: unknown,
  ) {
    if (body !== undefined) throw new BadRequestException('Unexpected body');
    return this.service.broadcast(id, requestId, network);
  }

  @Post(':requestId/refresh')
  @Roles('wallet-admin')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  refresh(
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Headers('x-bitcoin-network') network: string | undefined,
    @Body() body: unknown,
  ) {
    if (body !== undefined) throw new BadRequestException('Unexpected body');
    return this.service.refresh(id, requestId, network);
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
