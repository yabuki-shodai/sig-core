import {
  BadRequestException,
  ServiceUnavailableException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { EsploraClient } from '../clients/esplora-client.ts';
import type { Stats, Entry, Transaction } from '../dto/esplora-response.ts';
import { WalletRepository } from '../repositories/wallet-repository.ts';
import { firstAddress } from './first-address.ts';

@Injectable()
export class GetWallet {
  constructor(
    @Inject(EsploraClient) private readonly esplora: EsploraClient,
    @Inject(WalletRepository) private readonly repository: WalletRepository,
  ) {}

  get(id: string) {
    const { wallet, a, b } = this.repository.get(id);
    if (!a || !b || firstAddress(a, b) !== wallet.first_receive_address) {
      throw new ConflictException('Address mismatch');
    }
    return wallet;
  }

  list() {
    const pair = this.repository.findPair();
    return pair ? [this.get(String(pair.id))] : [];
  }

  async balance(id: string) {
    const { network, first_receive_address: address } = this.get(id);
    const [stats, outputs, tip] = await Promise.all([
      this.esplora.getBalance(address),
      this.esplora.getUtxos(address),
      this.esplora.getBlockHeight(),
    ]);
    if (stats?.address !== address || !Array.isArray(outputs))
      throw new ServiceUnavailableException();

    const confirmed_sats = this.integer(this.net(stats.chain_stats));
    const pending_sats = this.net(stats.mempool_stats);
    const total_sats = this.integer(confirmed_sats + pending_sats);
    const utxos = outputs.map((output) => ({
      ...this.entry(output, tip),
      vout: this.integer(output.vout),
      value_sats: this.integer(output.value),
    }));

    // 別々に取得した残高と未使用出力の整合性はサーバーで確認する。
    const unique = new Set(utxos.map((u) => u.txid + ':' + u.vout));
    if (
      unique.size !== utxos.length ||
      utxos.reduce((sum, u) => sum + u.value_sats, 0) !== total_sats
    )
      throw new ServiceUnavailableException('Inconsistent UTXOs');
    return {
      network,
      address,
      confirmed_sats,
      pending_sats,
      total_sats,
      utxos,
      checked_at: new Date().toISOString(),
    };
  }

  async transactions(id: string, after?: string) {
    if (
      after !== undefined &&
      (typeof after !== 'string' || !this.txid.test(after))
    )
      throw new BadRequestException('Invalid transaction cursor');
    const { network, first_receive_address: address } = this.get(id);
    const [history, tip] = await Promise.all([
      this.esplora.getTransactions(address, after),
      this.esplora.getBlockHeight(),
    ]);
    if (!Array.isArray(history)) throw new ServiceUnavailableException();
    const transactions = history.map((tx) =>
      this.transaction(tx, tip, address),
    );
    // Esplora は未承認分とは別に、承認済み取引を最大25件返す。
    const confirmed = transactions.filter((tx) => tx.confirmations > 0);
    const next = confirmed.length === 25 ? confirmed[24].txid : null;
    return {
      network,
      address,
      transactions,
      next,
      checked_at: new Date().toISOString(),
    };
  }

  private readonly txid = /^[0-9a-f]{64}$/;

  private integer(value: number) {
    if (!Number.isSafeInteger(value) || value < 0)
      throw new ServiceUnavailableException('Invalid explorer value');
    return value;
  }

  // 未承認の純増減は出金が多いと負になる。
  private net(stats: Stats) {
    return (
      this.integer(stats?.funded_txo_sum) - this.integer(stats?.spent_txo_sum)
    );
  }

  // UTXO と取引履歴で共通の承認数を計算する。
  private entry(item: Entry, tip: number) {
    if (
      typeof item?.txid !== 'string' ||
      !this.txid.test(item.txid) ||
      typeof item.status?.confirmed !== 'boolean'
    )
      throw new ServiceUnavailableException('Invalid transaction');
    const height = item.status.confirmed
      ? this.integer(item.status.block_height)
      : null;
    if (height !== null && height > this.integer(tip))
      throw new ServiceUnavailableException();
    const confirmations = height === null ? 0 : tip - height + 1;
    return { txid: item.txid, confirmations };
  }

  // 同じアドレスへのお釣りを含む受取額から、使用した出力の合計を引く。
  private transaction(tx: Transaction, tip: number, address: string) {
    const entry = this.entry(tx, tip);
    if (!Array.isArray(tx.vin) || !Array.isArray(tx.vout))
      throw new ServiceUnavailableException();
    let spent = 0;
    let received = 0;
    for (const vin of tx.vin) {
      if (vin?.is_coinbase) continue;
      if (!vin?.prevout) throw new ServiceUnavailableException();
      if (vin.prevout.scriptpubkey_address === address)
        spent += this.integer(vin.prevout.value);
    }
    for (const output of tx.vout) {
      if (!output) throw new ServiceUnavailableException();
      if (output.scriptpubkey_address === address)
        received += this.integer(output.value);
    }
    const block_time = entry.confirmations
      ? this.integer(tx.status.block_time)
      : null;
    return {
      ...entry,
      block_time,
      change_sats: this.integer(received) - this.integer(spent),
    };
  }
}
