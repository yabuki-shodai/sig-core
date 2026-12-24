import { isDeepStrictEqual } from 'node:util';
import { buildPsbt, estimateFee, multisigAddress, outputScript } from 'bitcoin';
import type { ApprovalTarget, KeyInfo, SigningRequest } from 'types';
import { confirmedOutputs } from '../clients/esplora-client.ts';
import { WalletError } from '../errors/wallet-error.ts';
import { getKeyInfo } from '../repositories/wallet-repository.ts';
import { walletSetting } from './wallet-setting.ts';

function matchesFee({ destination, fee_rate_sat_vb, plan }: ApprovalTarget) {
  const script = outputScript(destination, plan.network);
  const count = plan.inputs.length;
  const withChange = estimateFee(
    count,
    [script, new Uint8Array(34)],
    fee_rate_sat_vb,
  );
  if (plan.change)
    return plan.change.value_sats >= 330 && plan.fee_sats === withChange;
  // P2WSH のお釣りが330 satに届かないときだけ、残額を手数料に含める。
  return (
    plan.fee_sats >= estimateFee(count, [script], fee_rate_sat_vb) &&
    plan.fee_sats - withChange < 330
  );
}

export async function verifyTransaction(
  request: SigningRequest,
): Promise<KeyInfo> {
  const { target, signers } = request;
  const { plan } = target;
  const slot = process.env.SIGNER_SLOT;
  if (
    (slot !== 'A' && slot !== 'B') ||
    target.wallet_id !== process.env.WALLET_ID ||
    plan.network !== process.env.BITCOIN_NETWORK
  )
    throw new WalletError(409, 'Signer configuration mismatch');

  const own = await getKeyInfo(walletSetting('WALLET_TABLE_NAME'));
  const peer = slot === 'A' ? signers.B : signers.A;
  if (
    !isDeepStrictEqual(own, signers[slot]) ||
    peer.id !== process.env.PEER_SIGNER_ID ||
    peer.account_extended_public_key !== process.env.PEER_ACCOUNT_PUBLIC_KEY
  )
    throw new WalletError(409, 'Signer pair mismatch');

  try {
    if (!matchesFee(target) || buildPsbt(own, peer, target, plan) !== plan.psbt)
      throw new Error('Plan mismatch');
  } catch {
    throw new WalletError(409, 'Invalid signing transaction');
  }

  // 同じ親取引は一度だけ照会し、全入力の照合に共通の期限を設ける。
  const parents = new Map<string, unknown[]>();
  const signal = AbortSignal.timeout(5000);
  for (const input of plan.inputs) {
    const txid = input.txid.toLowerCase();
    let outputs = parents.get(txid);
    if (!outputs) {
      outputs = await confirmedOutputs(txid, signal);
      parents.set(txid, outputs);
    }
    const output = outputs[input.vout];
    const address = multisigAddress(
      own,
      peer,
      input.chain,
      input.address_index,
    );
    const script = Buffer.from(outputScript(address, plan.network)).toString(
      'hex',
    );
    if (
      !output ||
      typeof output !== 'object' ||
      !('value' in output) ||
      output.value !== input.value_sats ||
      !('scriptpubkey' in output) ||
      output.scriptpubkey !== script
    )
      throw new WalletError(409, 'Parent output mismatch');
  }
  return own;
}
