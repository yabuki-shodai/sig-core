import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { bitcoinNetwork } from '../configs/bitcoin.ts';
import type {
  AddressResponse,
  Utxo,
  Transaction,
} from '../dto/esplora-response.ts';

@Injectable()
export class EsploraClient {
  private get baseUrl() {
    const url =
      bitcoinNetwork() === 'mainnet'
        ? process.env.MAINNET_ESPLORA_URL
        : process.env.TESTNET_ESPLORA_URL;
    const base = url?.trim().replace(/\/+$/, '');
    if (!base)
      throw new ServiceUnavailableException('Bitcoin explorer not configured');
    return base;
  }

  // 承認済みと未承認の入出金集計を取得する。
  async getBalance(address: string) {
    const url = `${this.baseUrl}/address/${address}`;
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(10000),
        redirect: 'error',
      });
      if (!response.ok) throw new Error();
      return (await response.json()) as AddressResponse;
    } catch {
      throw new ServiceUnavailableException('Bitcoin explorer unavailable');
    }
  }

  // 受取アドレスの未使用出力を取得する。
  async getUtxos(address: string) {
    const url = `${this.baseUrl}/address/${address}/utxo`;
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(10000),
        redirect: 'error',
      });
      if (!response.ok) throw new Error();
      return (await response.json()) as Utxo[];
    } catch {
      throw new ServiceUnavailableException('Bitcoin explorer unavailable');
    }
  }

  // after 指定時は、その取引より古い承認済み取引を取得する。
  async getTransactions(address: string, after?: string) {
    const url = `${this.baseUrl}/address/${address}/txs${after ? '/chain/' + after : ''}`;
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(10000),
        redirect: 'error',
      });
      if (!response.ok) throw new Error();
      return (await response.json()) as Transaction[];
    } catch {
      throw new ServiceUnavailableException('Bitcoin explorer unavailable');
    }
  }

  // 承認数の計算に使う最新ブロック高を取得する。
  async getBlockHeight() {
    const url = `${this.baseUrl}/blocks/tip/height`;
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(10000),
        redirect: 'error',
      });
      if (!response.ok) throw new Error();
      return (await response.json()) as number;
    } catch {
      throw new ServiceUnavailableException('Bitcoin explorer unavailable');
    }
  }
}
