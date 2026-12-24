import { buildPsbt, multisigAddress, outputScript } from 'bitcoin';
import type { SigningRequest } from 'types';
import { deriveWalletKeys } from '../../src/blockchain/bitcoin/keys.ts';
const A = {
  id: 'signer-a',
  ...deriveWalletKeys(Buffer.alloc(32, 1), 'testnet').keyInfo,
};
const B = {
  id: 'signer-b',
  ...deriveWalletKeys(Buffer.alloc(32, 2), 'testnet').keyInfo,
};
const txid = 'ab'.repeat(32);
const request: SigningRequest = {
  signers: { A, B },
  target: {
    request_id: 'request-1',
    wallet_id: 'wallet-1',
    requested_by: 'alice',
    destination: multisigAddress(A, B, 0, 1),
    amount_sats: 3000,
    fee_rate_sat_vb: 1,
    plan: {
      id: 'plan-1',
      network: 'testnet',
      psbt: '',
      inputs: [
        { txid, vout: 0, value_sats: 3000, chain: 0, address_index: 0 },
        { txid, vout: 1, value_sats: 1000, chain: 1, address_index: 2 },
      ],
      fee_sats: 290,
      change: {
        address: multisigAddress(A, B, 1, 3),
        address_index: 3,
        value_sats: 710,
      },
    },
  },
};
const { target } = request;
const { plan } = target;
plan.psbt = buildPsbt(A, B, target, plan);
const parent = {
  txid,
  status: { confirmed: true },
  vout: plan.inputs.map((input) => ({
    value: input.value_sats,
    scriptpubkey: Buffer.from(
      outputScript(
        multisigAddress(A, B, input.chain, input.address_index),
        'testnet',
      ),
    ).toString('hex'),
  })),
};
export { request, parent };
