export function logApiError(operation: string, error: unknown) {
  // JSON の解析エラーなどには応答本文が含まれるため、例外をそのまま出力しない。
  let reason = "Unexpected error";
  if (error instanceof Error && "status" in error && typeof error.status === "number") {
    reason = `HTTP ${error.status}`;
  } else if (error instanceof SyntaxError) {
    reason = "Invalid JSON response";
  } else if (error instanceof Error && error.name === "TimeoutError") {
    reason = "Request timed out";
  } else if (error instanceof TypeError) {
    reason = "Request failed";
    const cause = error.cause;
    if (cause instanceof Error && "code" in cause && typeof cause.code === "string") {
      reason = cause.code;
    }
  }
  console.error(`[wallet-admin] ${operation} failed:`, reason);
}
