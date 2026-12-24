import { BadRequestException } from '@nestjs/common';
import { estimateFee, outputScript } from 'bitcoin';
import type { ApprovalTarget } from 'types';

const maxSats = 2_100_000_000_000_000;

function exactKeys(value: object, keys: string[]) {
  return (
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function identifier(value: string) {
  return typeof value === 'string' && /^[a-zA-Z0-9-]+$/.test(value);
}

function text(value: string) {
  return typeof value === 'string' && value.trim().length > 0;
}

function positive(value: number) {
  return Number.isSafeInteger(value) && value > 0 && value <= maxSats;
}

function index(value: number) {
  return Number.isInteger(value) && value >= 0 && value < 0x80000000;
}

function script(address: string, network: 'mainnet' | 'testnet') {
  try {
    return outputScript(address, network);
  } catch {
    throw new BadRequestException();
  }
}

export function validateTarget(target: ApprovalTarget) {
  if (
    !target ||
    !exactKeys(target, [
      'request_id',
      'wallet_id',
      'requested_by',
      'destination',
      'amount_sats',
      'fee_rate_sat_vb',
      'plan',
    ]) ||
    !identifier(target.request_id) ||
    !text(target.wallet_id) ||
    !text(target.requested_by) ||
    !positive(target.amount_sats) ||
    !positive(target.fee_rate_sat_vb)
  )
    throw new BadRequestException();
  const { plan } = target;
  if (
    !plan ||
    !exactKeys(plan, [
      'id',
      'network',
      'inputs',
      'change',
      'fee_sats',
      'psbt',
    ]) ||
    !identifier(plan.id) ||
    !['mainnet', 'testnet'].includes(plan.network) ||
    !Array.isArray(plan.inputs) ||
    !plan.inputs.length ||
    !positive(plan.fee_sats) ||
    !text(plan.psbt)
  )
    throw new BadRequestException();
  const bytes = Buffer.from(plan.psbt, 'base64');
  if (
    bytes.toString('base64') !== plan.psbt ||
    bytes.length <= 5 ||
    bytes.toString('hex', 0, 5) !== '70736274ff'
  )
    throw new BadRequestException();

  const seen = new Set<string>();
  let total = 0;
  for (const input of plan.inputs) {
    if (
      !input ||
      !exactKeys(input, [
        'txid',
        'vout',
        'chain',
        'address_index',
        'value_sats',
      ]) ||
      typeof input.txid !== 'string' ||
      !/^[a-f0-9]{64}$/.test(input.txid) ||
      !Number.isInteger(input.vout) ||
      input.vout < 0 ||
      input.vout >= 0xffffffff ||
      ![0, 1].includes(input.chain) ||
      !index(input.address_index) ||
      !positive(input.value_sats)
    )
      throw new BadRequestException();
    const key = input.txid + ':' + input.vout;
    total += input.value_sats;
    if (seen.has(key) || total > maxSats) throw new BadRequestException();
    seen.add(key);
  }

  const { change, network, fee_sats, inputs } = plan;
  const { amount_sats, fee_rate_sat_vb } = target;
  const destination = script(target.destination, network);
  const remainder = total - amount_sats;
  const withChange = estimateFee(
    inputs.length,
    [destination, new Uint8Array(34)],
    1,
  );
  // 釣銭を作ると330 sat未満になる場合だけ、余剰分を手数料に含める。
  if (change === null) {
    const minimum = estimateFee(inputs.length, [destination], 1);
    if (
      remainder !== fee_sats ||
      fee_rate_sat_vb > Math.floor(fee_sats / minimum) ||
      fee_rate_sat_vb <= Math.floor((remainder - 330) / withChange)
    )
      throw new BadRequestException();
  } else {
    if (
      !change ||
      !exactKeys(change, ['address', 'address_index', 'value_sats']) ||
      !index(change.address_index) ||
      !positive(change.value_sats) ||
      change.value_sats < 330 ||
      remainder - change.value_sats !== fee_sats ||
      fee_sats !== withChange * fee_rate_sat_vb
    )
      throw new BadRequestException();
    const output = script(change.address, network);
    if (output.length !== 34 || output[0] !== 0)
      throw new BadRequestException();
  }
}
