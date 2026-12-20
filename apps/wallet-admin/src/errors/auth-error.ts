import { redirect, unstable_rethrow } from "next/navigation";
import { logApiError } from "./log-api-error";

export class AuthHttpError extends Error {
  constructor(readonly status: number) {
    super(`Auth API returned HTTP ${status}`);
  }
}

export enum AuthError {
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
  if (error instanceof AuthHttpError && error.status === 401) redirect("/login");
  return null;
}
