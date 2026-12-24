import { estimateFee } from 'bitcoin';
import { describe, expect, it } from 'vitest';

const recipient = Buffer.from('0014' + '02'.repeat(20), 'hex');
const change = Buffer.from('0020' + '03'.repeat(32), 'hex');

describe('estimateFee', () => {
  it('署名済み2-of-2取引の実測vsizeとの差が1 vB以内になる', () => {
    // 架空の10,000 satの出力を使い、テスト鍵2本でSIGHASH_ALL署名した取引。
    const body =
      '0101010101010101010101010101010101010101010101010101010101010101010000000000ffffffff0128230000000000001600140202020202020202020202020202020202020202';
    const witness =
      '0400' +
      '483045022100c1511ed9616f728aafa617616268942317ccd183bad3ac9469435feccfc8ab670220776a2fa5523c63d7f09eeffe8a92cdfa1758cc894711faeaa36c359c9667b7f201' +
      '483045022100975423fb98e223be0fb5ef4e25e602fa250bdca8dca6d1ad2af7cab6820d63120220209744d4310afc231c4b40ed47fc1346edda51cbe5eebf85592139dcc0f3072901' +
      '47522102785c6ee41ef2d6da2cb01c7db2a718621f4304c12b57c53548b2130e68e4205e21039822622cf330b98e52e7357135bc93e1e5606a57a9819408734598fe5677b13452ae';
    const stripped = Buffer.from('02000000' + body + '00000000', 'hex');
    const signed = Buffer.from(
      '020000000001' + body + witness + '00000000',
      'hex',
    );
    const actual = Math.ceil((stripped.length * 3 + signed.length) / 4);
    const estimate = estimateFee(1, [recipient], 1);
    expect(actual).toBe(138);
    expect(estimate).toBeGreaterThanOrEqual(actual);
    expect(estimate).toBeLessThanOrEqual(actual + 1);
  });

  it('仮想サイズを切り上げてから手数料率を適用する', () => {
    expect(estimateFee(1, [recipient], 3)).toBe(138 * 3);
    expect(estimateFee(2, [recipient], 3)).toBe(235 * 3);
    expect(estimateFee(2, [recipient, change], 3)).toBe(278 * 3);
  });

  it('入力件数のCompactSizeが3バイトになる境界を扱う', () => {
    expect(estimateFee(252, [recipient], 1)).toBe(24360);
    expect(estimateFee(253, [recipient], 1)).toBe(24458);
  });

  it('不正な件数、手数料率、計算範囲外の値を拒否する', () => {
    expect(() => estimateFee(1, [], 1)).toThrow(RangeError);
    for (const value of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
      expect(() => estimateFee(value, [recipient], 1)).toThrow(RangeError);
      expect(() => estimateFee(1, [recipient], value)).toThrow(RangeError);
    }
  });
});
