import {
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  Post,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { Response } from 'express';
import { SignerClient } from './signer-client.js';
import { WalletStore } from './wallet-store.js';

function matches(header: string | undefined, token: string | undefined) {
  if (!token || !header) return false;
  const expected = Buffer.from('Bearer ' + token);
  const actual = Buffer.from(header);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

@Controller('wallets')
export class WalletController {
  constructor(
    @Inject(SignerClient) private readonly signers: SignerClient,
    @Inject(WalletStore) private readonly store: WalletStore,
  ) {}

  @Post()
  async register(
    @Headers('authorization') auth: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (!matches(auth, process.env.WALLET_ADMIN_TOKEN))
      throw new UnauthorizedException();
    const [a, b] = await Promise.all([
      this.signers.read('A'),
      this.signers.read('B'),
    ]);
    const { wallet, created } = this.store.register(a, b);
    response.status(created ? 201 : 200);
    return wallet;
  }

  @Get(':id')
  get(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
  ) {
    if (
      !matches(auth, process.env.WALLET_ADMIN_TOKEN) &&
      !matches(auth, process.env.WALLET_READ_TOKEN)
    ) {
      throw new UnauthorizedException();
    }
    return this.store.get(id);
  }
}
