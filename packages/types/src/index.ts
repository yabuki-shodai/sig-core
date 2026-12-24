export type BitcoinNetwork = "testnet" | "mainnet";

export const errorStatus = {
  API_KEY_INVALID: 401,
  NETWORK_MISMATCH: 409,
  SIGNER_NOT_INITIALIZED: 409,
  AUTH_UNAVAILABLE: 503,
  SIGNER_UNAVAILABLE: 503,
  EXPLORER_UNAVAILABLE: 503,
} as const;

export type ErrorCode = keyof typeof errorStatus;

export function isErrorCode(status: number, code: unknown): code is ErrorCode {
  return (
    typeof code === "string" &&
    Object.hasOwn(errorStatus, code) &&
    errorStatus[code as ErrorCode] === status
  );
}

export interface KeyInfo {
  id: string;
  network: BitcoinNetwork;
  master_fingerprint: string;
  derivation_path: string;
  account_extended_public_key: string;
}
