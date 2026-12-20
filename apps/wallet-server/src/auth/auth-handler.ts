import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CognitoClient } from '../clients/cognito-client.js';
import { ApiKeyGuard } from './api-key.guard.js';
import { AuthGuard, CurrentUser, SkipJwt, type Principal } from './auth.guard.js';

function field(value: unknown) {
  if (typeof value !== 'string' || !value || value.length > 8192)
    throw new BadRequestException();
  return value;
}

@UseGuards(ApiKeyGuard, AuthGuard)
@Controller('auth')
export class AuthHandler {
  constructor(@Inject(CognitoClient) private readonly client: CognitoClient) {}

  @SkipJwt()
  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  login(@Body('user') user: unknown, @Body('password') password: unknown) {
    return this.client.login(field(user), field(password));
  }

  @SkipJwt()
  @Post('mfa')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  mfa(
    @Body('user') user: unknown,
    @Body('session') session: unknown,
    @Body('step') step: unknown,
    @Body('code') code: unknown,
  ) {
    if (step !== 'SOFTWARE_TOKEN_MFA' && step !== 'MFA_SETUP')
      throw new BadRequestException();
    if (!/^\d{6}$/.test(field(code))) throw new BadRequestException();
    return this.client.challenge(
      field(user),
      field(session),
      step,
      field(code),
    );
  }

  @SkipJwt()
  @Post('new-password')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  password(
    @Body('user') user: unknown,
    @Body('session') session: unknown,
    @Body('password') password: unknown,
  ) {
    return this.client.challenge(
      field(user),
      field(session),
      'NEW_PASSWORD_REQUIRED',
      field(password),
    );
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Headers('authorization') authorization: string) {
    return this.client.logout(authorization.slice('Bearer '.length));
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  me(@CurrentUser() user: Principal) {
    return user;
  }
}
