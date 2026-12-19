import { headers } from "next/headers";
import { authorized } from "@/services/authorization";
import { loadWallet } from "@/clients/wallet-client";

export async function getWallet() {
  if (!authorized(await headers()))
    return { wallet: null, error: "管理画面に再ログインしてください。" };
  return loadWallet("GET");
}
