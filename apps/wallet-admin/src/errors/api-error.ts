import { isErrorCode, type ErrorCode } from "types";

export class ApiError extends Error {
  readonly status: number;
  readonly code?: ErrorCode;

  private constructor(status: number, code?: ErrorCode) {
    super(`API returned HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }

  static async from(response: Response) {
    // 本文が空、または JSON 以外でも HTTP ステータスを保持する。
    const body: unknown = await response.json().catch(() => null);
    const code = body && typeof body === "object" && "code" in body ? body.code : undefined;
    return new ApiError(response.status, isErrorCode(response.status, code) ? code : undefined);
  }

  get requiresLogin() {
    return this.status === 401 && this.code !== "API_KEY_INVALID";
  }
}
