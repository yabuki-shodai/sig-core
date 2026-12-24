import { apiError } from '../errors/api-error.ts';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { buildPsbt, isRecipientAddress, outputScript } from 'bitcoin';
import { randomUUID } from 'node:crypto';
import { selectCoins } from './coin-selection.ts';
import { GetWallet } from './get-wallet.ts';
import type { TransferInput } from '../dto/transfer-request.ts';
import { WalletRepository } from '../repositories/wallet-repository.ts';
import { WalletAddresses } from './wallet-addresses.ts';

@Injectable()
export class TransferRequests {
  constructor(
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
    return this.repository.createTransfer(wallet.id, username, input);
  }
}
