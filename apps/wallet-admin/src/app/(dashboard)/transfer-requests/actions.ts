"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { ApiError } from "@/errors/api-error";
import { transferRequestClient } from "@/clients/transfer-request-client";
import { requireAccessToken } from "@/cookies";
import { WalletError, walletMessage } from "@/errors/wallet-error";
import { parseBtc } from "@/utils/bitcoin";

export async function submitTransfer(walletId: string, form: FormData) {
  const token = await requireAccessToken();
  if (!(await headers()).get("origin")) return WalletError.InvalidOrigin;
  const destination = String(form.get("destination") ?? "").trim();
  const amount = parseBtc(String(form.get("amount") ?? "").trim());
  const rate = String(form.get("rate") ?? "").trim();
  if (!destination) return "送金先アドレスを入力してください。";
  if (!amount) return "金額は小数点以下8桁以内の正のBTCで入力してください。";
  if (!/^\d+$/.test(rate) || !Number.isSafeInteger(Number(rate)) || Number(rate) < 1)
    return "手数料率は1以上の整数で入力してください。";

  try {
    await transferRequestClient.create(token, walletId, {
      destination,
      amount_sats: amount,
      fee_rate_sat_vb: Number(rate),
    });
  } catch (error) {
    const message = walletMessage(error, "POST /wallets/:id/transfer-requests");
    if (error instanceof ApiError) {
      if (error.status === 400) return "送金先のアドレスとネットワークを確認してください。";
      if (error.status < 500 || error.code) return message;
    }
    return "申請結果を確認できません。再申請の前に一覧を再読み込みしてください。";
  }
  revalidatePath("/transfer-requests");
  return null;
}
