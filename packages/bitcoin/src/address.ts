import { createHash } from "node:crypto";
import { bech32, bech32m, createBase58check } from "@scure/base";
import type { BitcoinNetwork } from "types";

const base58 = createBase58check((bytes: Uint8Array) => createHash("sha256").update(bytes).digest());

export function outputScript(address: string, network: BitcoinNetwork): Uint8Array {
  if (typeof address !== "string" || !address || address.length > 90) {
    throw new Error("Invalid Bitcoin address");
  }

  if (/^(bc|tb)1/i.test(address)) {
    const codec = /^(bc|tb)1p/i.test(address) ? bech32m : bech32;
    const { prefix, words } = codec.decode(address);
    if (prefix !== (network === "mainnet" ? "bc" : "tb")) {
      throw new Error("Bitcoin address network mismatch");
    }
    const program = codec.fromWords(words.slice(1));
    if (words[0] === 0 && (program.length === 20 || program.length === 32)) {
      return Uint8Array.of(0, program.length, ...program);
    }
    if (words[0] === 1 && program.length === 32) {
      return Uint8Array.of(0x51, 32, ...program);
    }
    throw new Error("Unsupported witness program");
  }

  const [version, ...hash] = base58.decode(address);
  if (hash.length !== 20) throw new Error("Invalid Bitcoin address");
  if (version === (network === "mainnet" ? 0 : 111)) {
    // P2PKH
    return Uint8Array.of(0x76, 0xa9, 20, ...hash, 0x88, 0xac);
  }
  if (version === (network === "mainnet" ? 5 : 196)) {
    // P2SH
    return Uint8Array.of(0xa9, 20, ...hash, 0x87);
  }
  throw new Error("Invalid Bitcoin address version");
}

export function isRecipientAddress(address: string, network: BitcoinNetwork): boolean {
  try {
    outputScript(address, network);
    return true;
  } catch {
    return false;
  }
}
