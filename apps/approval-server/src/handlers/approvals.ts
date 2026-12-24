import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
} from '@nestjs/common';
import { CurrentUsername } from '../auth/auth.guard.js';
import { approvalStatus } from '../services/approval-status.js';
import type { ApprovalRecord, ApprovalDecision } from 'types';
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

  @Post(':requestId/:planId/decisions')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  decide(
    @Param('requestId') requestId: string,
    @Param('planId') planId: string,
    @CurrentUsername() username: string,
    @Body() body: Pick<ApprovalDecision, 'decision'>,
  ) {
    if (
      !body ||
      Object.keys(body).length !== 1 ||
      (body.decision !== 'approve' && body.decision !== 'reject')
    )
      throw new BadRequestException();
    const entry = {
      username,
      decision: body.decision,
      decided_at: new Date().toISOString(),
    };
    const updated = this.repository.decide(
      requestId,
      planId,
      entry,
      (current) => approvalStatus(current, entry),
    );
    return publicRecord(updated);
  }
}
