"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { planOperations, type PlanOperation } from "@/dto/transfer-request";
import { authClient } from "@/clients/auth-client";
import { handleCurrentUserError } from "@/errors/auth-error";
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

export async function updatePlan(walletId: string, requestId: string, operation: PlanOperation) {
  const token = await requireAccessToken();
  if (!(await headers()).get("origin")) return WalletError.InvalidOrigin;
  if (!Object.values(planOperations).includes(operation)) return WalletError.InvalidResponse;
  if (![walletId, requestId].every((id) => typeof id === "string" && /^[a-z0-9-]+$/i.test(id)))
    return WalletError.InvalidResponse;

  if (operation === "sign") {
    const user = await authClient.getCurrentUser(token).catch(handleCurrentUserError);
    if (typeof user === "string") return user;
    if (!user.admin) return WalletError.Forbidden;
  }
  try {
    await transferRequestClient.updatePlan(token, walletId, requestId, operation);
  } catch (error) {
    const message = walletMessage(
      error,
      `POST /wallets/:id/transfer-requests/:requestId/${operation}`,
    );
    if (operation === "sign") {
      // 一方の署名だけ保存されている場合もあるため、失敗時にも再取得する。
      revalidatePath("/signing-requests");
      revalidatePath("/transfer-requests");
      revalidatePath(`/transfer-requests/${requestId}`);
      if (error instanceof ApiError && (error.code || error.status < 500)) return message;
      return "署名結果を確認できません。各署名者の状態を確認してください。";
    }
    if (operation === "sync") {
      if (error instanceof ApiError && error.status < 500 && error.status !== 409) return message;
      if (error instanceof ApiError && error.code === "NETWORK_MISMATCH") return message;
      return "承認結果を照合できません。申請内容と承認サービスの接続状況を確認してください。";
    }
    if (operation === "submit") {
      if (error instanceof ApiError && error.status < 500) return message;
      return "承認依頼の結果を確認できません。再読み込みし、送金案作成済みのままなら同じ案で再試行してください。";
    }
    if (error instanceof ApiError && error.status === 409 && !error.code)
      return "送金案を作成できません。利用可能な残高と申請の状態を確認してください。";
    return message;
  }
  revalidatePath("/transfer-requests");
  revalidatePath(`/transfer-requests/${requestId}`);
  if (operation !== "prepare") revalidatePath("/approvals");
  if (operation === "sync" || operation === "sign") revalidatePath("/signing-requests");
  return null;
}
