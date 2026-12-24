import type { HDKey } from '@scure/bip32';
import { bip32Path, SigHash, Transaction } from '@scure/btc-signer';
import type { SigningRequest, SigningResponse } from 'types';
import { requireApproval } from './require-approval.ts';
import { verifyTransaction } from './verify-transaction.ts';
import { withSigningKey } from './with-signing-key.ts';

function signInput(
  tx: Transaction,
  index: number,
  root: HDKey,
  path: number[],
) {
  let key = root;
  let secret: Uint8Array | null = null;
  try {
    for (const segment of path) {
      const child = key.deriveChild(segment);
      if (key !== root) key.wipePrivateData();
      key = child;
    }
    // HDKey.privateKey はコピーを返すため、鍵本体と別に消去する。
    secret = key.privateKey;
    if (!secret || !tx.signIdx(secret, index, [SigHash.ALL]))
      throw new Error('Input signing failed');
    const signatures = tx.getInput(index).partialSig;
    if (signatures?.length !== 1) throw new Error('Unexpected signature count');
    const [publicKey, signature] = signatures[0];
    return {
      input_index: index,
      public_key: Buffer.from(publicKey).toString('hex'),
      signature: Buffer.from(signature).toString('hex'),
    };
  } finally {
    secret?.fill(0);
    if (key !== root) key.wipePrivateData();
  }
}

export async function signTransfer(
  request: SigningRequest,
): Promise<SigningResponse> {
  const { target } = request;
  await requireApproval(target);
  const own = await verifyTransaction(request);
  const { plan } = target;
  const tx = Transaction.fromPSBT(Buffer.from(plan.psbt, 'base64'));
  const account = bip32Path(own.derivation_path);
  return withSigningKey(own, (root) => ({
    request_id: target.request_id,
    plan_id: plan.id,
    signer_id: own.id,
    signatures: plan.inputs.map((input, index) =>
      signInput(tx, index, root, [
        ...account,
        input.chain,
        input.address_index,
      ]),
    ),
  }));
}
