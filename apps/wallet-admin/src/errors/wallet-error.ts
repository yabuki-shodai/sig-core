import { redirect, unstable_rethrow } from "next/navigation";
import type { Result } from "@/dto/wallet-response";
import { logApiError } from "./log-api-error";

export class WalletHttpError extends Error {
  constructor(readonly status: number) {
    super(`Wallet API returned HTTP ${status}`);
  }
}

export enum WalletError {
  MainnetRegistrationUnsupported = "現在のウォレットサーバーは Mainnet での新規登録に対応していません。",
  NetworkMismatch = "ウォレットのネットワークが管理画面の設定と一致しません。",
  InvalidResponse = "ウォレット情報の形式が正しくありません。",
  ConnectionFailed = "ウォレット情報を取得できません。接続先を確認して再読み込みしてください。",
  Forbidden = "この操作を実行する権限がありません。",
  VerificationFailed = "鍵情報またはアドレスを検証できません。Signer の初期化と設定を確認してください。",
  SignerUnavailable = "Signer の設定と接続状況を確認してください。",
  ApiFailed = "ウォレット API でエラーが発生しました。",
  InvalidOrigin = "登録元を確認できません。",
  PermissionCheckFailed = "権限を確認できません。",
}

export function failure(error: WalletError): Result {
  return { wallet: null, error };
}

export function handleWalletError(error: unknown, method: "GET" | "POST") {
  unstable_rethrow(error);
  logApiError(`${method} /wallets`, error);
  if (error instanceof SyntaxError) return failure(WalletError.InvalidResponse);
  if (!(error instanceof WalletHttpError)) return failure(WalletError.ConnectionFailed);

  switch (error.status) {
    case 401:
      redirect("/login");
    case 403:
      return failure(WalletError.Forbidden);
    case 409:
      return failure(WalletError.VerificationFailed);
    case 503:
      return failure(WalletError.SignerUnavailable);
    default:
      return failure(WalletError.ApiFailed);
  }
}
