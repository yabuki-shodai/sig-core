import { ApiKeyGuard } from './auth/api-key.guard.js';
import { APP_GUARD } from '@nestjs/core';
import { AuthGuard } from './auth/auth.guard.js';
import { Access } from './auth/access.js';
import { AuthHandler } from './auth/auth-handler.js';
import { CognitoClient } from './clients/cognito-client.js';
import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './handlers/app/get-handler.js';
import { AppService } from './services/get-hello.js';
import { CreateWalletHandler } from './handlers/wallet/create-handler.js';
import { GetWalletHandler } from './handlers/wallet/get-handler.js';
import { CreateWallet } from './services/create-wallet.js';
import { GetWallet } from './services/get-wallet.js';
import { WalletRepository } from './repositories/wallet-repository.js';
import { SignerClient } from './clients/signer-client.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'wallet-server',
    }),
  ],
  controllers: [
    AuthHandler,
    AppController,
    CreateWalletHandler,
    GetWalletHandler,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ApiKeyGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    Access,
    CognitoClient,
    AppService,
    CreateWallet,
    GetWallet,
    WalletRepository,
    SignerClient,
  ],
})
export class AppModule {}
