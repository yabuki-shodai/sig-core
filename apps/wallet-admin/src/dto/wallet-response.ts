import { failure, WalletError } from "@/errors/wallet-error";

export type Wallet = { id: string; address: string };
export type Result = { wallet: Wallet | null; error?: WalletError; canRegister?: boolean };

export function parseWallet(data: unknown, expectedNetwork: "testnet" | "mainnet"): Result {
  if (!data || typeof data !== "object") return failure(WalletError.InvalidResponse);

  const {
    id,
    network,
    threshold,
    signer_count,
    first_receive_address: address,
  } = data as Record<string, unknown>;

  if (network !== expectedNetwork) return failure(WalletError.NetworkMismatch);
  if (threshold !== 2 || signer_count !== 2) return failure(WalletError.InvalidResponse);
  if (typeof id !== "string" || !id) return failure(WalletError.InvalidResponse);
  const prefix = network === "mainnet" ? "bc1q" : "tb1q";
  if (
    typeof address !== "string" ||
    !address.startsWith(prefix) ||
    !/^[02-9ac-hj-np-z]{58}$/.test(address.slice(prefix.length))
  )
    return failure(WalletError.InvalidResponse);

  return { wallet: { id, address } };
}

export function parseWalletList(wallets: unknown, expectedNetwork: "testnet" | "mainnet"): Result {
  if (!Array.isArray(wallets) || wallets.length > 1) return failure(WalletError.InvalidResponse);
  if (wallets.length === 0) return { wallet: null };
  return parseWallet(wallets[0], expectedNetwork);
}
