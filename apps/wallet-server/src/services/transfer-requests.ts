import { apiError } from '../errors/api-error.ts';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { isRecipientAddress } from 'bitcoin';
import type { TransferInput } from '../dto/transfer-request.ts';
import { WalletRepository } from '../repositories/wallet-repository.ts';
import { WalletAddresses } from './wallet-addresses.ts';

@Injectable()
export class TransferRequests {
  constructor(
    @Inject(WalletAddresses) private readonly addresses: WalletAddresses,
    @Inject(WalletRepository) private readonly repository: WalletRepository,
  ) {}

  list(id: string) {
    const { wallet } = this.addresses.read(id);
    return this.repository.listTransfers(wallet.id);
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
