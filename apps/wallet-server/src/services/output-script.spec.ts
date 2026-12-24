import { isRecipientAddress, outputScript } from 'bitcoin';
import { describe, expect, it } from 'vitest';

const hash = '000102030405060708090a0b0c0d0e0f10111213';
const program = hash + '1415161718191a1b1c1d1e1f';

describe('outputScript', () => {
  it.each([
    ['P2PKH', 'mfWyW5fc9NUj75YAnFgoRLrjxgLDn2MMth', '76a914' + hash + '88ac'],
    ['P2SH', '2MsFFCK16VhsCcvPXruztdzzcTZEQCbNKjJ', 'a914' + hash + '87'],
    ['P2WPKH', 'tb1qqqqsyqcyq5rqwzqfpg9scrgwpugpzysnl25zw8', '0014' + hash],
    [
      'P2WSH',
      'tb1qqqqsyqcyq5rqwzqfpg9scrgwpugpzysnzs23v9ccrydpk8qarc0s4taa33',
      '0020' + program,
    ],
    [
      'P2TR',
      'tb1pqqqsyqcyq5rqwzqfpg9scrgwpugpzysnzs23v9ccrydpk8qarc0slua5fd',
      '5120' + program,
    ],
  ])('%s の出力とネットワークを検証する', (_, address, expected) => {
    expect(isRecipientAddress(address, 'testnet')).toBe(true);
    expect(Buffer.from(outputScript(address, 'testnet')).toString('hex')).toBe(
      expected,
    );
    expect(isRecipientAddress(address, 'mainnet')).toBe(false);
    expect(() => outputScript(address, 'mainnet')).toThrow();
  });

  it.each([
    'mfWyW5fc9NUj75YAnFgoRLrjxgLDn2MMta',
    'tb1qqqqsyqcyq5rqwzqfpg9scrgwpugpzysnl25zwa',
    'tb1pqqqsyqcyq5rqwzqfpg9scrgwpugpzysnzs23v9ccrydpk8qarc0slua5fa',
  ])('チェックサム不正の宛先を拒否する %s', (address) => {
    expect(isRecipientAddress(address, 'testnet')).toBe(false);
    expect(() => outputScript(address, 'testnet')).toThrow();
  });
});
