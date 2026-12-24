import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  HttpCode,
  Inject,
  Post,
} from '@nestjs/common';
import type { ApprovalTarget } from 'types';
import { Services } from '../auth/auth.guard.js';
import { ApprovalRepository } from '../repositories/approval-repository.js';
import { validateTarget } from '../services/validate-target.js';

@Controller('internal/approvals')
export class InternalApprovals {
  constructor(
    @Inject(ApprovalRepository) private readonly repository: ApprovalRepository,
  ) {}

  @Get(':requestId/:planId')
  @Services('wallet', 'signer-a', 'signer-b')
  @Header('Cache-Control', 'no-store')
  detail(
    @Param('requestId') requestId: string,
    @Param('planId') planId: string,
  ) {
    return this.repository.get(requestId, planId);
  }

  @Post()
  @Services('wallet')
  @HttpCode(200)
  submit(@Body() target: ApprovalTarget) {
    validateTarget(target);
    return this.repository.submit(target);
  }
}
