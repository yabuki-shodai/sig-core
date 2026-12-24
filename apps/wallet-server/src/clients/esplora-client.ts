import { apiError } from '../errors/api-error.ts';
import type { BitcoinNetwork } from 'types';
import { Injectable } from '@nestjs/common';
import { bitcoinNetwork } from '../configs/bitcoin.ts';
import type {
  AddressResponse,
  Utxo,
  Transaction,
} from '../dto/esplora-response.ts';

// すでに受理された可能性のある競合・残高不足・ポリシー拒否は含めない。
const invalidTransaction = new Set([
  'TX decode failed',
  'bad-txns-vin-empty',
  'bad-txns-vout-empty',
  'bad-txns-inputs-duplicate',
  'bad-txns-vout-negative',
  'bad-txns-vout-toolarge',
  'bad-txns-txouttotal-toolarge',
  'bad-txns-prevout-null',
]);

@Injectable()
export class EsploraClient {
  private get baseUrl() {
    const url =
      bitcoinNetwork() === 'mainnet'
        ? process.env.MAINNET_ESPLORA_URL
        : process.env.TESTNET_ESPLORA_URL;
    const base = url?.trim().replace(/\/+$/, '');
    if (!base) throw apiError('EXPLORER_UNAVAILABLE');
    return base;
  }

  assertBroadcastConfigured(network: BitcoinNetwork) {
    if (network !== bitcoinNetwork()) throw apiError('NETWORK_MISMATCH');
    const base = this.baseUrl;
    if (!URL.canParse(base)) throw apiError('EXPLORER_UNAVAILABLE');
    const url = new URL(base);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (
      url.username ||
      url.password ||
      url.href.includes('?') ||
      url.href.includes('#') ||
      (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
    )
      throw apiError('EXPLORER_UNAVAILABLE');
  }

  async broadcast(
    network: BitcoinNetwork,
    { txid, raw_tx }: { txid: string; raw_tx: string },
  ): Promise<'accepted' | 'rejected' | 'unknown'> {
    this.assertBroadcastConfigured(network);
    if (!/^[a-f0-9]{64}$/.test(txid) || !/^(?:[a-f0-9]{2})+$/i.test(raw_tx))
      return 'rejected';
    try {
      const response = await fetch(this.baseUrl + '/tx', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: raw_tx,
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
      const result = (await response.text()).trim();
      if (response.status === 200 && result === txid) return 'accepted';
      if (
        response.status === 400 &&
        invalidTransaction.has(
          result.replace(/^sendrawtransaction RPC error: /, ''),
        )
      )
        return 'rejected';
      return 'unknown';
    } catch {
      // 送信後の切断やタイムアウトでは入力予約を維持し、保存済みtxidで照会する。
      return 'unknown';
    }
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
      throw apiError('EXPLORER_UNAVAILABLE');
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
      throw apiError('EXPLORER_UNAVAILABLE');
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
      throw apiError('EXPLORER_UNAVAILABLE');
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
      throw apiError('EXPLORER_UNAVAILABLE');
    }
  }
}
