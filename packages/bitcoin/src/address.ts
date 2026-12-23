import { createHash } from "node:crypto";
import { bech32, bech32m, createBase58check } from "@scure/base";
import type { BitcoinNetwork } from "types";

const base58 = createBase58check((bytes: Uint8Array) => createHash("sha256").update(bytes).digest());

// P2PKH、P2SH、SegWit v0、Taproot の送金先をネットワークとチェックサムで検証する。
export function isRecipientAddress(address: string, network: BitcoinNetwork): boolean {
  if (typeof address !== "string" || !address || address.length > 90) return false;
  try {
    if (/^(bc|tb)1/i.test(address)) {
      const codec = /^(bc|tb)1p/i.test(address) ? bech32m : bech32;
      const { prefix, words } = codec.decode(address);
      if (prefix !== (network === "mainnet" ? "bc" : "tb")) return false;
      const size = codec.fromWords(words.slice(1)).length;
      return words[0] === 0 ? size === 20 || size === 32 : words[0] === 1 && size === 32;
    }
    const data = base58.decode(address);
    const versions = network === "mainnet" ? [0, 5] : [111, 196];
    return data.length === 21 && versions.includes(data[0]);
  } catch {
    return false;
  }
}
