function compactSizeBytes(value: number) {
  if (value < 253) return 1;
  if (value <= 0xffff) return 3;
  if (value <= 0xffffffff) return 5;
  return 9;
}

export function estimateFee(
  inputCount: number,
  outputScripts: readonly Uint8Array[],
  feeRate: number,
): number {
  if (
    !Number.isSafeInteger(inputCount) ||
    inputCount < 1 ||
    !outputScripts.length
  ) {
    throw new RangeError("Invalid transaction counts");
  }
  if (!Number.isSafeInteger(feeRate) || feeRate < 1) {
    throw new RangeError("Invalid fee rate");
  }

  // version、入出力数、空の scriptSig を含む各入力、各出力、locktime。
  const baseBytes =
    4 +
    compactSizeBytes(inputCount) +
    41 * inputCount +
    compactSizeBytes(outputScripts.length) +
    outputScripts.reduce(
      (sum, script) =>
        sum + 8 + compactSizeBytes(script.length) + script.length,
      0,
    ) +
    4;

  // スタック数、空要素、署名2本（ハッシュ種別込みで各最大73バイト）、2-of-2 スクリプト。
  const witnessPerInput = 1 + 1 + 2 * (1 + 73) + (1 + 71);
  const weight = baseBytes * 4 + 2 + inputCount * witnessPerInput;
  const fee = Math.ceil(weight / 4) * feeRate;
  if (!Number.isSafeInteger(weight) || !Number.isSafeInteger(fee)) {
    throw new RangeError("Fee calculation overflow");
  }
  return fee;
}
