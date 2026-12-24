import { bip32Path, Transaction } from "@scure/btc-signer";
import type { KeyInfo, TransferPlan } from "types";
import { outputScript } from "./address.ts";
import { multisigOutput } from "./multisig.ts";

function sats(value: number) {
  if (!Number.isSafeInteger(value) || value <= 0 || value > 2_100_000_000_000_000) {
    throw new Error("Invalid satoshi amount");
  }
  return BigInt(value);
}

export function buildPsbt(
  a: KeyInfo,
  b: KeyInfo,
  request: { destination: string; amount_sats: number },
  plan: Omit<TransferPlan, "psbt">,
): string {
  if (plan.network !== a.network || plan.network !== b.network || !plan.inputs.length) {
    throw new Error("Invalid transfer plan");
  }

  const tx = new Transaction();
  const seen = new Set<string>();
  for (const { txid, vout, value_sats, chain, address_index } of plan.inputs) {
    const outpoint = txid.toLowerCase() + ":" + vout;
    if (
      seen.has(outpoint) ||
      !/^[0-9a-f]{64}$/i.test(txid) ||
      !Number.isInteger(vout) ||
      vout < 0 ||
      vout >= 0xffffffff
    ) {
      throw new Error("Invalid transaction input");
    }
    seen.add(outpoint);
    const { keys, address, witnessScript } = multisigOutput(a, b, chain, address_index);
    tx.addInput({
      txid,
      index: vout,
      witnessUtxo: { script: outputScript(address, plan.network), amount: sats(value_sats) },
      witnessScript,
      bip32Derivation: keys.map(({ publicKey, info }) => [
        publicKey,
        {
          fingerprint: Number.parseInt(info.master_fingerprint, 16),
          path: [...bip32Path(info.derivation_path), chain, address_index],
        },
      ]),
    });
  }

  tx.addOutput({
    script: outputScript(request.destination, plan.network),
    amount: sats(request.amount_sats),
  });
  if (plan.change) {
    const { address } = multisigOutput(a, b, 1, plan.change.address_index);
    if (address !== plan.change.address) throw new Error("Change address mismatch");
    tx.addOutput({
      script: outputScript(address, plan.network),
      amount: sats(plan.change.value_sats),
    });
  }
  if (tx.fee !== sats(plan.fee_sats)) throw new Error("Transfer fee mismatch");
  return Buffer.from(tx.toPSBT(0)).toString("base64");
}
