import type { SigningRequest, SigningResponse } from 'types';

// JSONの各階層で許可した項目だけを受け入れる。
function fields(
  value: unknown,
  keys: string[],
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function index(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function keyInfo(value: unknown) {
  return (
    fields(value, [
      'id',
      'network',
      'master_fingerprint',
      'derivation_path',
      'account_extended_public_key',
    ]) &&
    text(value.id) &&
    (value.network === 'testnet' || value.network === 'mainnet') &&
    text(value.master_fingerprint) &&
    /^[a-f0-9]{8}$/.test(value.master_fingerprint) &&
    text(value.derivation_path) &&
    text(value.account_extended_public_key) &&
    /^(xpub|tpub)[1-9A-HJ-NP-Za-km-z]{107}$/.test(
      value.account_extended_public_key,
    )
  );
}

function input(value: unknown) {
  return (
    fields(value, ['txid', 'vout', 'value_sats', 'chain', 'address_index']) &&
    text(value.txid) &&
    /^[a-f0-9]{64}$/i.test(value.txid) &&
    index(value.vout) &&
    Number.isSafeInteger(value.value_sats) &&
    (value.chain === 0 || value.chain === 1) &&
    index(value.address_index)
  );
}

function transferPlan(value: unknown) {
  if (!fields(value, ['id', 'network', 'inputs', 'fee_sats', 'change', 'psbt']))
    return false;
  const { change } = value;
  return (
    text(value.id) &&
    (value.network === 'testnet' || value.network === 'mainnet') &&
    Array.isArray(value.inputs) &&
    value.inputs.length > 0 &&
    value.inputs.every(input) &&
    Number.isSafeInteger(value.fee_sats) &&
    text(value.psbt) &&
    (change === null ||
      (fields(change, ['address', 'address_index', 'value_sats']) &&
        text(change.address) &&
        index(change.address_index) &&
        Number.isSafeInteger(change.value_sats)))
  );
}

export function isSigningRequest(value: unknown): value is SigningRequest {
  if (!fields(value, ['target', 'signers'])) return false;
  const { target, signers } = value;
  return (
    fields(signers, ['A', 'B']) &&
    keyInfo(signers.A) &&
    keyInfo(signers.B) &&
    fields(target, [
      'request_id',
      'wallet_id',
      'requested_by',
      'destination',
      'amount_sats',
      'fee_rate_sat_vb',
      'plan',
    ]) &&
    text(target.request_id) &&
    text(target.wallet_id) &&
    text(target.requested_by) &&
    text(target.destination) &&
    Number.isSafeInteger(target.amount_sats) &&
    Number.isSafeInteger(target.fee_rate_sat_vb) &&
    transferPlan(target.plan)
  );
}

function partialSignature(value: unknown) {
  return (
    fields(value, ['input_index', 'public_key', 'signature']) &&
    index(value.input_index) &&
    text(value.public_key) &&
    /^0[23][a-f0-9]{64}$/i.test(value.public_key) &&
    text(value.signature) &&
    /^30(?:[a-f0-9]{2}){7,71}01$/i.test(value.signature)
  );
}

export function isSigningResponse(value: unknown): value is SigningResponse {
  return (
    fields(value, ['request_id', 'plan_id', 'signer_id', 'signatures']) &&
    text(value.request_id) &&
    text(value.plan_id) &&
    text(value.signer_id) &&
    Array.isArray(value.signatures) &&
    value.signatures.length > 0 &&
    value.signatures.every(partialSignature)
  );
}
