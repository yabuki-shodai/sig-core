import { Controller, Get, Header, Inject, Param } from '@nestjs/common';
import type { ApprovalRecord } from 'types';
import { ApprovalRepository } from '../repositories/approval-repository.js';

function publicRecord({ plan, ...record }: ApprovalRecord) {
  const { id, network, fee_sats, change } = plan;
  return { ...record, plan: { id, network, fee_sats, change } };
}

@Controller('approvals')
export class Approvals {
  constructor(
    @Inject(ApprovalRepository) private readonly repository: ApprovalRepository,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list() {
    return this.repository.listPending().map(publicRecord);
  }

  @Get(':requestId/:planId')
  @Header('Cache-Control', 'no-store')
  detail(
    @Param('requestId') requestId: string,
    @Param('planId') planId: string,
  ) {
    return publicRecord(this.repository.get(requestId, planId));
  }
}
