import { ConflictException } from '@nestjs/common';
import { estimateFee } from 'bitcoin';
import type { SpendableInput } from 'types';

const maxSats = 2_100_000_000_000_000;
const minChangeSats = 330;
// アドレスの採番前なので、見積もりには P2WSH の出力スクリプト長だけを使う。
const changeScript = new Uint8Array(34);

export function selectCoins(
  candidates: SpendableInput[],
  destinationScript: Uint8Array,
  amountSats: number,
  feeRate: number,
) {
  if (
    !Number.isSafeInteger(amountSats) ||
    amountSats <= 0 ||
    amountSats > maxSats ||
    !Number.isSafeInteger(feeRate) ||
    feeRate <= 0
  )
    throw new ConflictException('Invalid transfer amount or fee rate');

  const seen = new Set<string>();
  for (const { txid, vout, value_sats } of candidates) {
    const outpoint = txid.toLowerCase() + ':' + vout;
    if (
      seen.has(outpoint) ||
      !Number.isSafeInteger(value_sats) ||
      value_sats <= 0 ||
      value_sats > maxSats
    )
      throw new ConflictException('Invalid or duplicate input');
    seen.add(outpoint);
  }

  const sorted = candidates.toSorted(
    (a, b) =>
      b.value_sats - a.value_sats ||
      a.txid.localeCompare(b.txid) ||
      a.vout - b.vout,
  );
  const inputs: SpendableInput[] = [];
  let total = 0;
  for (const candidate of sorted) {
    inputs.push(candidate);
    total += candidate.value_sats;
    if (total > maxSats) throw new ConflictException('Invalid input total');
    const remainder = total - amountSats;
    if (remainder <= 0) continue;

    // 極端な手数料率でも乗算前に残額を超えることを判定する。
    const vsize = estimateFee(inputs.length, [destinationScript], 1);
    if (feeRate > Math.floor(remainder / vsize)) continue;
    const changeVsize = estimateFee(
      inputs.length,
      [destinationScript, changeScript],
      1,
    );
    if (feeRate <= Math.floor((remainder - minChangeSats) / changeVsize)) {
      const fee_sats = changeVsize * feeRate;
      return { inputs, fee_sats, change_sats: remainder - fee_sats };
    }
    return { inputs, fee_sats: remainder, change_sats: 0 };
  }
  throw new ConflictException('Insufficient balance');
}
