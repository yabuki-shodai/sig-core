import { createHash } from "node:crypto";
import { HDKey } from "@scure/bip32";
import { bech32 } from "@scure/base";
import type { BitcoinNetwork, KeyInfo } from "types";

export const testnetVersions = { public: 0x043587cf, private: 0x04358394 };
export function accountPath(network: BitcoinNetwork) {
  return network === "testnet" ? "m/48'/1'/0'/2'" : "m/48'/0'/0'/2'";
}

export function childKey(info: KeyInfo, chain: 0 | 1, index: number) {
  const encoded = info.account_extended_public_key;
  if (
    (info.network !== "testnet" && info.network !== "mainnet") ||
    info.derivation_path !== accountPath(info.network) ||
    typeof info.master_fingerprint !== "string" ||
    !/^[a-f0-9]{8}$/.test(info.master_fingerprint) ||
    typeof encoded !== "string" ||
    !encoded.startsWith(info.network === "testnet" ? "tpub" : "xpub") ||
    encoded.length !== 111
  ) {
    throw new Error("Invalid Bitcoin key metadata");
  }
  const account = HDKey.fromExtendedKey(
    encoded,
    info.network === "testnet" ? testnetVersions : undefined,
  );
  if (
    account.depth !== 4 ||
    account.index !== 0x80000002 ||
    account.publicExtendedKey !== encoded
  ) {
    throw new Error("Expected a BIP48 account key");
  }
  const child = account.deriveChild(chain).deriveChild(index);
  return Buffer.from(child.publicKey!);
}

export function multisigOutput(a: KeyInfo, b: KeyInfo, chain: 0 | 1, index: number) {
  if ((chain !== 0 && chain !== 1) || !Number.isInteger(index) || index < 0 || index >= 2 ** 31) {
    throw new Error("Invalid address path");
  }
  if (a.network !== b.network) throw new Error("Signer network mismatch");
  const keys = [a, b]
    .map((info) => ({ info, publicKey: childKey(info, chain, index) }))
    .sort((left, right) => Buffer.compare(left.publicKey, right.publicKey));
  const [first, second] = keys.map((key) => key.publicKey);
  if (a.id === b.id || first.equals(second)) throw new Error("Duplicate signer");
  // OP_2 <33-byte key> <33-byte key> OP_2 OP_CHECKMULTISIG
  const script = Buffer.concat([
    Buffer.of(0x52, 33),
    first,
    Buffer.of(33),
    second,
    Buffer.of(0x52, 0xae),
  ]);
  const program = createHash("sha256").update(script).digest();
  const address = bech32.encode(a.network === "mainnet" ? "bc" : "tb", [
    0,
    ...bech32.toWords(program),
  ]);
  return { keys, address, witnessScript: script };
}

export function multisigAddress(a: KeyInfo, b: KeyInfo, chain: 0 | 1, index: number) {
  return multisigOutput(a, b, chain, index).address;
}
