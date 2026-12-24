import { Body, Controller, HttpCode, Inject, Post } from '@nestjs/common';
import type { ApprovalTarget } from 'types';
import { Services } from '../auth/auth.guard.js';
import { ApprovalRepository } from '../repositories/approval-repository.js';
import { validateTarget } from '../services/validate-target.js';

@Controller('internal/approvals')
export class InternalApprovals {
  constructor(
    @Inject(ApprovalRepository) private readonly repository: ApprovalRepository,
  ) {}

  @Post()
  @Services('wallet')
  @HttpCode(200)
  submit(@Body() target: ApprovalTarget) {
    validateTarget(target);
    return this.repository.submit(target);
  }
}
