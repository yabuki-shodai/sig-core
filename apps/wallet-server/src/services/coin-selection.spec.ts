import { ConflictException } from '@nestjs/common';
import type { SpendableInput } from 'types';
import { describe, expect, it } from 'vitest';
import { selectCoins } from './coin-selection.ts';

const destination = new Uint8Array(22);

function coin(
  value_sats: number,
  vout = 0,
  txid = 'ab'.repeat(32),
): SpendableInput {
  return { txid, vout, value_sats, chain: 0, address_index: 0 };
}

describe('selectCoins', () => {
  it('金額降順に選び、入力を追加するたびに手数料を再計算する', () => {
    const small = coin(100, 1);
    const large = coin(1200, 2);
    const medium = coin(800, 3);
    const candidates = [small, medium, large];
    const plan = selectCoins(candidates, destination, 1000, 2);
    expect(plan).toEqual({
      inputs: [large, medium],
      fee_sats: 556,
      change_sats: 444,
    });
    expect(candidates).toEqual([small, medium, large]);
  });

  it('同額ならtxidとvoutの順で選ぶ', () => {
    const first = coin(1300);
    const second = coin(1300, 1);
    const third = coin(1300, 0, 'ef'.repeat(32));
    expect(
      selectCoins([third, second, first], destination, 1000, 1).inputs,
    ).toEqual([first]);
  });

  it.each([
    [1138, 138, 0],
    [1510, 510, 0],
    [1511, 181, 330],
  ])('入力合計 %i sat のときお釣りの下限を守る', (value, fee, change) => {
    const plan = selectCoins([coin(value)], destination, 1000, 1);
    expect(plan.fee_sats).toBe(fee);
    expect(plan.change_sats).toBe(change);
    expect(value).toBe(1000 + plan.fee_sats + plan.change_sats);
  });

  it('手数料が1 sat不足する場合も送金額を減らさない', () => {
    expect(() => selectCoins([], destination, 1000, 1)).toThrow(
      ConflictException,
    );
    expect(() => selectCoins([coin(1137)], destination, 1000, 1)).toThrow(
      ConflictException,
    );
    expect(() =>
      selectCoins([coin(700), coin(534, 1)], destination, 1000, 1),
    ).toThrow(ConflictException);
  });

  it('同じ出力を重複して使わない', () => {
    expect(() =>
      selectCoins(
        [coin(800), coin(800, 0, 'AB'.repeat(32))],
        destination,
        1000,
        1,
      ),
    ).toThrow(ConflictException);
  });

  it('無効な金額や過大な手数料率を拒否する', () => {
    for (const n of [-1, 0, 1.5, NaN, Number.MAX_SAFE_INTEGER, 2 ** 53]) {
      expect(() => selectCoins([coin(n)], destination, 1000, 1)).toThrow(
        ConflictException,
      );
      expect(() => selectCoins([coin(2000)], destination, n, 1)).toThrow(
        ConflictException,
      );
      expect(() => selectCoins([coin(2000)], destination, 1000, n)).toThrow(
        ConflictException,
      );
    }
  });
});
