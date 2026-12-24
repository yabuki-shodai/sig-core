import { apiError } from '../errors/api-error.ts';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { SpendableInput } from 'types';
import { EsploraClient } from '../clients/esplora-client.ts';
import type { Stats, Entry, Transaction } from '../dto/esplora-response.ts';
import { WalletAddresses } from './wallet-addresses.ts';

@Injectable()
export class GetWallet {
  constructor(
    @Inject(EsploraClient) private readonly esplora: EsploraClient,
    @Inject(WalletAddresses) private readonly addresses: WalletAddresses,
  ) {}

  get(id: string) {
    return this.addresses.read(id).wallet;
  }

  list() {
    const pair = this.addresses.findPair();
    return pair ? [this.get(String(pair.id))] : [];
  }

  async balance(id: string) {
    const { wallet, changes } = this.addresses.read(id);
    const address = wallet.first_receive_address;
    const sources = [
      { chain: 0 as const, address_index: 0, address },
      ...changes.map((c) => ({ ...c, chain: 1 as const })),
    ];
    const [tip, balances] = await Promise.all([
      this.esplora.getBlockHeight(),
      Promise.all(sources.map((source) => this.addressBalance(source.address))),
    ]);
    const confirmed_sats = this.integer(
      balances.reduce((sum, b) => sum + b.confirmed, 0),
    );
    const pending_sats = balances.reduce((sum, b) => sum + b.pending, 0);
    const total_sats = this.integer(confirmed_sats + pending_sats);
    const utxos = balances.flatMap(({ outputs }, i) =>
      outputs.map((output) => ({
        ...sources[i],
        ...this.entry(output, tip),
        vout: this.integer(output.vout),
        value_sats: output.value,
      })),
    );
    const unique = new Set(utxos.map((u) => u.txid + ':' + u.vout));
    if (unique.size !== utxos.length) throw apiError('EXPLORER_UNAVAILABLE');
    return {
      network: wallet.network,
      address,
      confirmed_sats,
      pending_sats,
      total_sats,
      utxos,
      checked_at: new Date().toISOString(),
    };
  }

  async spendableInputs(id: string): Promise<SpendableInput[]> {
    const { utxos } = await this.balance(id);
    // 未承認の受取とお釣りは親取引が確定するまで使わない。
    return utxos
      .filter((u) => u.confirmations > 0 && u.value_sats > 0)
      .map(({ txid, vout, value_sats, chain, address_index }) => ({
        txid,
        vout,
        value_sats,
        chain,
        address_index,
      }));
  }

  // いずれかのアドレスの照会に失敗した場合は、部分的な残高を返さない。
  private async addressBalance(address: string) {
    const [stats, outputs] = await Promise.all([
      this.esplora.getBalance(address),
      this.esplora.getUtxos(address),
    ]);
    if (stats?.address !== address || !Array.isArray(outputs))
      throw apiError('EXPLORER_UNAVAILABLE');
    const confirmed = this.integer(this.net(stats.chain_stats));
    const pending = this.net(stats.mempool_stats);
    const total = outputs.reduce((sum, u) => sum + this.integer(u?.value), 0);
    if (total !== confirmed + pending) throw apiError('EXPLORER_UNAVAILABLE');
    return { confirmed, pending, outputs };
  }

  async transactions(id: string, after?: string) {
    if (
      after !== undefined &&
      (typeof after !== 'string' || !this.txid.test(after))
    )
      throw new BadRequestException('Invalid transaction cursor');
    const { wallet, changes } = this.addresses.read(id);
    const { network, first_receive_address: address } = wallet;
    const owned = new Set([address, ...changes.map((c) => c.address)]);
    const [history, tip] = await Promise.all([
      changes.length
        ? this.mergedHistory([...owned], after)
        : this.esplora.getTransactions(address, after),
      this.esplora.getBlockHeight(),
    ]);
    if (!Array.isArray(history)) throw apiError('EXPLORER_UNAVAILABLE');
    const transactions = history.map((tx) => this.transaction(tx, tip, owned));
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

  // Esplora のカーソルはアドレスごとに異なる。各履歴を新しい順に併合し、同じ取引は一度だけ数える。
  private async mergedHistory(addresses: string[], after?: string) {
    const seen = new Map<string, Transaction>();
    let queries = addresses.map((address) => ({
      address,
      cursor: undefined as string | undefined,
    }));
    while (queries.length) {
      const pages = await Promise.all(
        queries.map((q) => this.esplora.getTransactions(q.address, q.cursor)),
      );
      const more = pages.flatMap((page, i) => {
        if (!Array.isArray(page)) throw apiError('EXPLORER_UNAVAILABLE');
        for (const tx of page) {
          if (!tx?.status || !this.txid.test(tx.txid))
            throw apiError('EXPLORER_UNAVAILABLE');
          seen.set(tx.txid, tx);
        }
        const confirmed = page.filter((tx) => tx.status.confirmed);
        const last = confirmed.at(-1);
        if (confirmed.length !== 25 || !last) return [];
        if (last.txid === queries[i].cursor)
          throw apiError('EXPLORER_UNAVAILABLE');
        return [
          {
            address: queries[i].address,
            cursor: last.txid,
            height: last.status.block_height,
          },
        ];
      });
      const all = [...seen.values()];
      const confirmed = all
        .filter((tx) => tx.status.confirmed)
        .sort((a, b) => b.status.block_height - a.status.block_height);
      const start = after
        ? confirmed.findIndex((tx) => tx.txid === after) + 1
        : 0;
      const page = confirmed.slice(start, start + 25);
      const boundary = page[24]?.status.block_height;
      queries = more.filter(
        (q) =>
          (after && !start) || boundary === undefined || q.height >= boundary,
      );
      if (!queries.length) {
        if (after && !start)
          throw new BadRequestException('Unknown transaction cursor');
        return after
          ? page
          : [...all.filter((tx) => !tx.status.confirmed), ...page];
      }
    }
    return [];
  }

  private readonly txid = /^[0-9a-f]{64}$/;

  private integer(value: number) {
    if (!Number.isSafeInteger(value) || value < 0)
      throw apiError('EXPLORER_UNAVAILABLE');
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
      throw apiError('EXPLORER_UNAVAILABLE');
    const height = item.status.confirmed
      ? this.integer(item.status.block_height)
      : null;
    if (height !== null && height > this.integer(tip))
      throw apiError('EXPLORER_UNAVAILABLE');
    const confirmations = height === null ? 0 : tip - height + 1;
    return { txid: item.txid, confirmations };
  }

  // お釣りアドレスへの戻り分を含む受取額から、使用した出力の合計を引く。
  private transaction(tx: Transaction, tip: number, owned: Set<string>) {
    const entry = this.entry(tx, tip);
    if (!Array.isArray(tx.vin) || !Array.isArray(tx.vout))
      throw apiError('EXPLORER_UNAVAILABLE');
    let spent = 0;
    let received = 0;
    for (const vin of tx.vin) {
      if (vin?.is_coinbase) continue;
      if (!vin?.prevout) throw apiError('EXPLORER_UNAVAILABLE');
      if (owned.has(vin.prevout.scriptpubkey_address ?? ''))
        spent += this.integer(vin.prevout.value);
    }
    for (const output of tx.vout) {
      if (!output) throw apiError('EXPLORER_UNAVAILABLE');
      if (owned.has(output.scriptpubkey_address ?? ''))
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
