"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { walletClient } from "@/clients/wallet-client";
import { config } from "@/configs/config";
import { requireAccessToken } from "@/cookies";
import { failure, handleWalletError, WalletError } from "@/errors/wallet-error";

export async function registerWallet() {
  const token = await requireAccessToken();
  if (!(await headers()).get("origin")) {
    console.error("[wallet-admin] registerWallet failed: missing Origin");
    return failure(WalletError.InvalidOrigin);
  }
  if (config.bitcoinNetwork === "mainnet")
    return failure(WalletError.MainnetRegistrationUnsupported);
  const result = await walletClient
    .register(token)
    .catch((error) => handleWalletError(error, "POST"));
  if (result.wallet) {
    revalidatePath("/signers");
    revalidatePath("/wallets");
  }
  return result;
}
