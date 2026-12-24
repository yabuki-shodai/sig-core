import { EsploraClient } from '../clients/esplora-client.ts';
import { ApprovalClient } from '../clients/approval-client.ts';
import { apiError } from '../errors/api-error.ts';
import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { buildPsbt, finalizeTransaction, isRecipientAddress, outputScript } from 'bitcoin';
import { randomUUID } from 'node:crypto';
import { selectCoins } from './coin-selection.ts';
import { CollectSignatures } from './collect-signatures.ts';
import { GetWallet } from './get-wallet.ts';
import type { ApprovalTarget, BitcoinNetwork, TransferPlan } from 'types';
import type { TransferInput, TransferRequest } from '../dto/transfer-request.ts';
import { WalletRepository } from '../repositories/wallet-repository.ts';
import { WalletAddresses } from './wallet-addresses.ts';

@Injectable()
export class TransferRequests {
  constructor(
    @Inject(EsploraClient) private readonly esplora: EsploraClient,
    @Inject(CollectSignatures) private readonly signatures: CollectSignatures,
    @Inject(ApprovalClient) private readonly approvals: ApprovalClient,
    @Inject(GetWallet) private readonly getWallet: GetWallet,
    @Inject(WalletAddresses) private readonly addresses: WalletAddresses,
    @Inject(WalletRepository) private readonly repository: WalletRepository,
  ) {}

  list(id: string) {
    const { wallet } = this.addresses.read(id);
    return this.repository.listTransfers(wallet.id);
  }

  detail(id: string, requestId: string) {
    const { wallet } = this.addresses.read(id);
    const request = this.repository.getTransfer(wallet.id, requestId);
    const plan =
      request.status === 'pending'
        ? null
        : this.repository.getTransferPlan(wallet.id, requestId);
    return { ...request, network: wallet.network, plan };
  }

  async submit(id: string, requestId: string, network: string | undefined) {
    const request = this.detail(id, requestId);
    if (request.network !== network) throw apiError('NETWORK_MISMATCH');
    if (request.status === 'awaiting_approval') return request;
    if (request.status !== 'prepared') throw new ConflictException();
    await this.approvals.submit(approvalTarget(request));
    try {
      this.repository.transitionTransfer(id, requestId, 'prepared', 'awaiting_approval');
    } catch (error) {
      // 並行する同じ依頼の受付が先に完了した場合だけ成功として扱う。
      if (!(error instanceof ConflictException) ||
        this.repository.getTransfer(id, requestId).status !== 'awaiting_approval')
        throw error;
    }
    return this.detail(id, requestId);
  }

  async sync(id: string, requestId: string, network: string | undefined) {
    const request = this.detail(id, requestId);
    if (request.network !== network) throw apiError('NETWORK_MISMATCH');
    if (request.status === 'approved' || request.status === 'rejected') return request;
    if (request.status !== 'awaiting_approval') throw new ConflictException();

    const { status } = await this.approvals.get(approvalTarget(request));
    if (status !== 'pending') {
      try {
        this.repository.transitionTransfer(id, requestId, 'awaiting_approval', status);
      } catch (error) {
        if (!(error instanceof ConflictException) ||
          this.repository.getTransfer(id, requestId).status !== status)
          throw error;
      }
    }
    return this.detail(id, requestId);
  }

  async sign(id: string, requestId: string, network: string | undefined) {
    const request = this.detail(id, requestId);
    if (request.network !== network) throw apiError('NETWORK_MISMATCH');
    if (request.status === 'signed') return request;
    if (request.status !== 'approved' && request.status !== 'signing')
      throw new ConflictException();
    const { a, b } = this.repository.get(id);
    await this.signatures.collect({
      target: approvalTarget(request),
      signers: { A: a, B: b },
    });
    return this.detail(id, requestId);
  }

  async broadcast(id: string, requestId: string, network: string | undefined) {
    const request = this.detail(id, requestId);
    if (request.network !== network) throw apiError('NETWORK_MISMATCH');
    if (request.status !== 'signed') throw new ConflictException();
    const target = approvalTarget(request);
    const approval = await this.approvals.get(target);
    if (approval.status !== 'approved') throw new ConflictException();

    const { a, b } = this.repository.get(id);
    const signatures = this.repository.getSignatures(target.plan.id);
    const saved = this.repository.getTransaction(target.plan.id);
    if (!saved) throw new ConflictException();
    let verified: { txid: string; raw_tx: string };
    try {
      verified = finalizeTransaction({ target, signers: { A: a, B: b } }, signatures);
    } catch {
      throw new ConflictException('Invalid signed transaction');
    }
    if (verified.txid !== saved.txid || verified.raw_tx !== saved.raw_tx)
      throw new ConflictException('Transaction mismatch');

    this.esplora.assertBroadcastConfigured(request.network);
    // 送信権を確保した後に停止した場合は、再送せず保存済みの txid を照会する。
    this.repository.transitionTransfer(id, requestId, 'signed', 'broadcasting');
    const result = await this.esplora.broadcast(request.network, saved);
    if (result === 'accepted') {
      this.repository.recordBroadcast(id, requestId, target.plan.id, saved.txid);
    } else {
      try {
        this.repository.transitionTransfer(
          id, requestId, 'broadcasting', result === 'rejected' ? 'failed' : 'broadcast_unknown',
        );
      } catch (error) {
        if (!(error instanceof ConflictException)) throw error;
        const current = this.repository.getTransfer(id, requestId);
        if (current.txid !== saved.txid || !current.broadcast_at) throw error;
      }
    }
    return this.detail(id, requestId);
  }

  async refresh(id: string, requestId: string, network: string | undefined) {
    const request = this.detail(id, requestId);
    if (request.network !== network) throw apiError('NETWORK_MISMATCH');
    if (
      !['broadcasting', 'broadcast_unknown', 'broadcast', 'confirmed'].includes(request.status) ||
      !request.txid || !request.plan || request.plan.network !== network
    ) throw new ConflictException();

    const { txid, plan } = request;
    const status = await this.esplora.getTransactionStatus(request.network, txid);
    if (!status) {
      if (await this.esplora.hasConfirmedConflict(request.network, txid, plan.inputs))
        this.repository.recordRefresh(id, requestId, txid, request, 'failed');
    } else {
      let confirmations = 0;
      if (status.confirmed) {
        const tip = await this.esplora.getBlockHeight();
        if (!Number.isSafeInteger(tip) || tip < status.block_height)
          throw apiError('EXPLORER_UNAVAILABLE');
        confirmations = tip - status.block_height + 1;
        if (!Number.isSafeInteger(confirmations)) throw apiError('EXPLORER_UNAVAILABLE');
      }
      this.repository.recordRefresh(id, requestId, txid, request, confirmations);
    }
    return this.detail(id, requestId);
  }

  async prepare(id: string, requestId: string, network: string | undefined) {
    const { wallet } = this.addresses.read(id);
    if (network !== wallet.network) throw apiError('NETWORK_MISMATCH');
    const request = this.repository.getTransfer(id, requestId);
    const existing = this.repository.getTransferPlan(id, requestId);
    if (existing) return existing;

    const candidates = await this.getWallet.spendableInputs(id);
    // 照会中に同じ申請の送金案が確定した場合、予約済み入力を再選択しない。
    const prepared = this.repository.getTransferPlan(id, requestId);
    if (prepared) return prepared;
    const { inputs, fee_sats, change_sats } = selectCoins(
      this.repository.unreservedInputs(candidates),
      outputScript(request.destination, network),
      request.amount_sats,
      request.fee_rate_sat_vb,
    );
    const { a, b } = this.repository.get(id);
    return this.addresses.savePlan(id, requestId, change_sats, (change) => {
      const plan = { id: randomUUID(), network: wallet.network, inputs, fee_sats, change };
      return { ...plan, psbt: buildPsbt(a, b, request, plan) };
    });
  }

  create(
    id: string,
    network: string | undefined,
    username: string,
    input: TransferInput,
  ) {
    const { wallet } = this.addresses.read(id);
    if (network !== wallet.network) throw apiError('NETWORK_MISMATCH');
    if (!isRecipientAddress(input?.destination, wallet.network))
      throw new BadRequestException('Invalid destination');
    const { amount_sats, fee_rate_sat_vb } = input;
    if (
      !Number.isSafeInteger(amount_sats) ||
      amount_sats <= 0 ||
      amount_sats > 2_100_000_000_000_000
    )
      throw new BadRequestException('Invalid amount');
    if (!Number.isSafeInteger(fee_rate_sat_vb) || fee_rate_sat_vb <= 0)
      throw new BadRequestException('Invalid fee rate');
    const request = this.repository.createTransfer(wallet.id, username, input);
    return this.repository.getTransfer(wallet.id, request.id);
  }
}

export function approvalTarget(
  request: TransferRequest & { network: BitcoinNetwork; plan: TransferPlan | null },
): ApprovalTarget {
  const { plan } = request;
  if (!plan || plan.network !== request.network) throw new ConflictException();
  return {
    request_id: request.id,
    wallet_id: request.wallet_id,
    requested_by: request.requested_by,
    destination: request.destination,
    amount_sats: request.amount_sats,
    fee_rate_sat_vb: request.fee_rate_sat_vb,
    plan: {
      id: plan.id,
      network: plan.network,
      inputs: plan.inputs.map(({ txid, vout, chain, address_index, value_sats }) => ({
        txid, vout, chain, address_index, value_sats,
      })),
      change: plan.change && {
        address: plan.change.address,
        address_index: plan.change.address_index,
        value_sats: plan.change.value_sats,
      },
      fee_sats: plan.fee_sats,
      psbt: plan.psbt,
    },
  };
}
