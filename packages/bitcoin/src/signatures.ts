import { secp256k1 } from "@noble/curves/secp256k1.js";
import { SigHash, Transaction } from "@scure/btc-signer";
import type { SigningRequest, SigningResponse } from "types";
import { childKey } from "./multisig.ts";
import { buildPsbt } from "./psbt.ts";

function fields(value: unknown, keys: string[]): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

export function verifyPartialSignatures(
  request: SigningRequest,
  slot: "A" | "B",
  response: unknown,
): SigningResponse {
  const { target, signers } = request;
  const { plan } = target;
  const signer = signers[slot];
  if (
    !fields(response, ["request_id", "plan_id", "signer_id", "signatures"]) ||
    response.request_id !== target.request_id ||
    response.plan_id !== plan.id ||
    response.signer_id !== signer.id ||
    !Array.isArray(response.signatures) ||
    response.signatures.length !== plan.inputs.length
  )
    throw new Error("Signing response mismatch");

  const psbt = buildPsbt(signers.A, signers.B, target, plan);
  if (psbt !== plan.psbt) throw new Error("Signing transaction mismatch");
  const tx = Transaction.fromPSBT(Buffer.from(psbt, "base64"));
  const signatures: SigningResponse["signatures"] = [];
  for (const entry of response.signatures) {
    if (!fields(entry, ["input_index", "public_key", "signature"]))
      throw new Error("Invalid signature fields");
    const { input_index, public_key, signature } = entry;
    if (
      typeof input_index !== "number" ||
      !Number.isSafeInteger(input_index) ||
      input_index < 0 ||
      input_index >= plan.inputs.length ||
      signatures[input_index]
    )
      throw new Error("Invalid or duplicate input index");
    const { chain, address_index, value_sats } = plan.inputs[input_index];
    const pubkey = childKey(signer, chain, address_index);
    if (
      public_key !== pubkey.toString("hex") ||
      typeof signature !== "string" ||
      !/^30(?:[a-f0-9]{2}){7,71}01$/i.test(signature)
    )
      throw new Error("Invalid signature encoding");

    const { witnessScript } = tx.getInput(input_index);
    if (!witnessScript) throw new Error("Missing witness script");
    const digest = tx.preimageWitnessV0(
      input_index,
      witnessScript,
      SigHash.ALL,
      BigInt(value_sats),
    );
    const der = Buffer.from(signature, "hex").subarray(0, -1);
    if (!secp256k1.verify(der, digest, pubkey, { format: "der", lowS: true, prehash: false }))
      throw new Error("Invalid partial signature");
    signatures[input_index] = { input_index, public_key, signature };
  }
  return { request_id: target.request_id, plan_id: plan.id, signer_id: signer.id, signatures };
}
