import { redirect, unstable_rethrow } from "next/navigation";
import { logApiError } from "./log-api-error";
import { ApiError } from "./api-error";

export enum AuthError {
  Configuration = "管理画面の接続設定を確認してください。",
  Unexpected = "処理を完了できませんでした。操作名と発生時刻を添えて管理者に連絡してください。",
  InvalidOrigin = "ログイン元を確認できません。",
  ConnectionFailed = "認証サーバーに接続できません。",
  InvalidPassword = "新しいパスワードが要件を満たしていません。",
  InvalidInput = "入力内容を確認してください。",
  SignInFailed = "認証に失敗しました。もう一度ログインしてください。",
  Forbidden = "この管理画面を利用する権限がありません。",
  TooManyRequests = "しばらく待ってから再試行してください。",
  ServiceUnavailable = "認証サービスを利用できません。",
}

export function handleCurrentUserError(error: unknown) {
  unstable_rethrow(error);
  logApiError("GET /auth/me", error);
  if (!(error instanceof ApiError)) return AuthError.ConnectionFailed;
  if (error.requiresLogin) redirect("/login");
  if (error.code === "API_KEY_INVALID") return AuthError.Configuration;
  if (error.code === "AUTH_UNAVAILABLE") return AuthError.ServiceUnavailable;
  if (error.status === 403) return AuthError.Forbidden;
  if (error.status === 429) return AuthError.TooManyRequests;
  return AuthError.Unexpected;
}
