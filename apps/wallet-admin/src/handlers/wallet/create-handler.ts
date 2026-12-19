"use server";
import { headers } from "next/headers";
import { authorized } from "@/services/authorization";
import { loadWallet } from "@/clients/wallet-client";

export async function registerWallet() {
  const request = await headers();
  if (!authorized(request) || !request.get("origin"))
    return { wallet: null, error: "登録元を確認できません。再ログインしてください。" };
  return loadWallet("POST");
}
