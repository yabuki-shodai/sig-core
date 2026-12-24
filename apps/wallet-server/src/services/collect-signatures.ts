import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { finalizeTransaction, verifyPartialSignatures } from 'bitcoin';
import type { SigningRequest, SigningResponse } from 'types';
import { ApprovalClient } from '../clients/approval-client.ts';
import { SignerClient } from '../clients/signer-client.ts';
import { apiError } from '../errors/api-error.ts';
import { WalletRepository } from '../repositories/wallet-repository.ts';

@Injectable()
export class CollectSignatures {
  private readonly running = new Map<string, Promise<void>>();

  constructor(
    @Inject(ApprovalClient) private readonly approvals: ApprovalClient,
    @Inject(SignerClient) private readonly signers: SignerClient,
    @Inject(WalletRepository) private readonly repository: WalletRepository,
  ) {}

  async collect(request: SigningRequest) {
    const planId = request.target.plan.id;
    const current = this.running.get(planId);
    if (current) return current;
    const task = this.collectMissing(request);
    this.running.set(planId, task);
    try {
      await task;
    } finally {
      this.running.delete(planId);
    }
  }

  private async collectMissing(request: SigningRequest) {
    const { target } = request;
    const { request_id, wallet_id, plan } = target;
    const approval = await this.approvals.get(target);
    if (approval.status !== 'approved') throw new ConflictException();

    const { status } = this.repository.getTransfer(wallet_id, request_id);
    if (status === 'signed') return;
    if (status === 'approved')
      this.repository.transitionTransfer(wallet_id, request_id, 'approved', 'signing');
    else if (status !== 'signing') throw new ConflictException();

    const saved = this.repository.getSignatures(plan.id);
    const missing = (['A', 'B'] as const).filter((slot) => !saved[slot]);
    // 片方の障害時にも、もう片方の検証・保存が終わるまで待つ。
    const results = await Promise.allSettled(
      missing.map((slot) => this.collectSlot(request, slot)),
    );
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason;
    }

    const signatures = this.repository.getSignatures(plan.id);
    let transaction: { txid: string; raw_tx: string };
    try {
      transaction = finalizeTransaction(request, signatures);
    } catch {
      throw new ConflictException('Invalid signed transaction');
    }
    this.repository.saveTransaction(wallet_id, request_id, plan.id, transaction);
  }

  private async collectSlot(request: SigningRequest, slot: 'A' | 'B') {
    const { request_id, plan } = request.target;
    let signature: SigningResponse;
    try {
      const result = await this.signers.sign(slot, request);
      signature = verifyPartialSignatures(request, slot, result);
    } catch {
      this.repository.saveSignature(request_id, plan.id, slot, null);
      throw apiError('SIGNER_UNAVAILABLE');
    }
    this.repository.saveSignature(request_id, plan.id, slot, signature);
  }
}
