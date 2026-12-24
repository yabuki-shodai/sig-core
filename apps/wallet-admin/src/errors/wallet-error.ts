import { redirect, unstable_rethrow } from "next/navigation";
import type { Result } from "@/dto/wallet-response";
import { logApiError } from "./log-api-error";
import { ApiError } from "./api-error";

export enum WalletError {
  Configuration = "管理画面の接続設定を確認してください。",
  AuthUnavailable = "認証サービスを利用できません。",
  NotInitialized = "Signer の初期化状態を確認してください。",
  ExplorerUnavailable = "入出金情報を取得できません。Bitcoin の照会先設定と接続状況を確認してください。",
  NotFound = "ウォレットが見つかりません。一覧へ戻ってください。",
  TooManyRequests = "しばらく待ってから再試行してください。",
  InvalidCursor = "履歴の指定が正しくありません。最新の履歴に戻ってください。",
  NetworkMismatch = "ウォレットのネットワークが管理画面の設定と一致しません。",
  InvalidResponse = "ウォレット情報の形式が正しくありません。",
  ConnectionFailed = "ウォレット情報を取得できません。接続先を確認して再読み込みしてください。",
  Forbidden = "この操作を実行する権限がありません。",
  VerificationFailed = "ウォレットを検証できません。管理者に連絡してください。",
  SignerUnavailable = "Signer の設定と接続状況を確認してください。",
  ApiFailed = "処理を完了できませんでした。操作名と発生時刻を添えて管理者に連絡してください。",
  InvalidOrigin = "登録元を確認できません。",
  RegistrationUnknown = "登録結果を確認できません。一覧を再読み込みしてください。",
}

export function failure(error: WalletError): Result {
  return { wallet: null, error };
}

export function walletMessage(error: unknown, operation: string): WalletError {
  unstable_rethrow(error);
  logApiError(operation, error);
  if (error instanceof SyntaxError) return WalletError.InvalidResponse;
  if (!(error instanceof ApiError)) return WalletError.ConnectionFailed;
  if (error.requiresLogin) redirect("/login");
  switch (error.code) {
    case "API_KEY_INVALID":
      return WalletError.Configuration;
    case "AUTH_UNAVAILABLE":
      return WalletError.AuthUnavailable;
    case "NETWORK_MISMATCH":
      return WalletError.NetworkMismatch;
    case "SIGNER_NOT_INITIALIZED":
      return WalletError.NotInitialized;
    case "SIGNER_UNAVAILABLE":
      return WalletError.SignerUnavailable;
    case "EXPLORER_UNAVAILABLE":
      return WalletError.ExplorerUnavailable;
  }
  switch (error.status) {
    case 403:
      return WalletError.Forbidden;
    case 404:
      return WalletError.NotFound;
    case 409:
      return WalletError.VerificationFailed;
    case 429:
      return WalletError.TooManyRequests;
    default:
      return WalletError.ApiFailed;
  }
}

export function handleWalletError(error: unknown, method: "GET" | "POST") {
  const message = walletMessage(error, `${method} /wallets`);
  if (method === "POST" && !(error instanceof ApiError))
    return failure(WalletError.RegistrationUnknown);
  return failure(message);
}
