import { ApiError } from "./api-error";

export function logApiError(operation: string, error: unknown) {
  // JSON の解析エラーなどには応答本文が含まれるため、例外をそのまま出力しない。
  let reason = "Unexpected error";
  if (error instanceof ApiError) {
    reason = `HTTP ${error.status} ${error.code ?? ""}`.trim();
  } else if (error instanceof SyntaxError) {
    reason = "Invalid JSON response";
  } else if (error instanceof Error && error.name === "TimeoutError") {
    reason = "Request timed out";
  } else if (error instanceof TypeError) {
    reason = "Request failed";
  }
  console.error(`[wallet-admin] ${operation} failed:`, reason);
}
