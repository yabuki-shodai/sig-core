import { Approvals } from './handlers/approvals.js';
import { InternalApprovals } from './handlers/internal-approvals.js';
import { ApprovalRepository } from './repositories/approval-repository.js';
import { APP_GUARD } from '@nestjs/core';
import { Access } from './auth/access.js';
import { AuthGuard } from './auth/auth.guard.js';
import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'approval-server',
    }),
  ],
  controllers: [AppController, Approvals, InternalApprovals],
  providers: [
    ApprovalRepository,
    AppService,
    Access,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
