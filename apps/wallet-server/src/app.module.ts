import { ApprovalClient } from './clients/approval-client.ts';
import { ApiKeyGuard } from './auth/api-key.guard.ts';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { HttpErrorFilter } from './errors/http-error-filter.ts';
import { AuthGuard } from './auth/auth.guard.ts';
import { Access } from './auth/access.ts';
import { AuthHandler } from './auth/auth-handler.ts';
import { CognitoClient } from './clients/cognito-client.ts';
import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './handlers/app/get-handler.ts';
import { AppService } from './services/get-hello.ts';
import { CreateWalletHandler } from './handlers/wallet/create-handler.ts';
import { TransferRequestHandler } from './handlers/wallet/transfer-request-handler.ts';
import { CollectSignatures } from './services/collect-signatures.ts';
import { TransferRequests } from './services/transfer-requests.ts';
import { GetWalletHandler } from './handlers/wallet/get-handler.ts';
import { CreateWallet } from './services/create-wallet.ts';
import { WalletAddresses } from './services/wallet-addresses.ts';
import { GetWallet } from './services/get-wallet.ts';
import { WalletRepository } from './repositories/wallet-repository.ts';
import { EsploraClient } from './clients/esplora-client.ts';
import { SignerClient } from './clients/signer-client.ts';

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
    TransferRequestHandler,
  ],
  providers: [
    { provide: APP_FILTER, useClass: HttpErrorFilter },
    { provide: APP_GUARD, useClass: ApiKeyGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    Access,
    CognitoClient,
    ApprovalClient,
    AppService,
    CreateWallet,
    GetWallet,
    CollectSignatures,
    TransferRequests,
    WalletAddresses,
    WalletRepository,
    SignerClient,
    EsploraClient,
  ],
})
export class AppModule {}
