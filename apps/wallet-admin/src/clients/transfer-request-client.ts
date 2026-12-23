import { config } from "@/configs/config";
import type { TransferInput, TransferRequest } from "@/dto/transfer-request";
import { WalletHttpError } from "@/errors/wallet-error";
import { backendClient } from "./backend-client";

export class TransferRequestClient {
  async list(token: string, walletId: string): Promise<TransferRequest[]> {
    const response = await backendClient.fetch(
      `/wallets/${encodeURIComponent(walletId)}/transfer-requests`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (!response.ok) throw new WalletHttpError(response.status);
    const rows: TransferRequest[] = await response.json();
    if (
      !Array.isArray(rows) ||
      !rows.every(
        (row) =>
          row.wallet_id === walletId &&
          typeof row.destination === "string" &&
          Number.isSafeInteger(row.amount_sats) &&
          Number.isSafeInteger(row.fee_rate_sat_vb) &&
          Number.isFinite(Date.parse(row.created_at)) &&
          row.status === "pending",
      )
    )
      throw new Error("Invalid transfer request list");
    return rows;
  }

  async create(token: string, walletId: string, input: TransferInput) {
    const response = await backendClient.fetch(
      `/wallets/${encodeURIComponent(walletId)}/transfer-requests`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "X-Bitcoin-Network": config.bitcoinNetwork,
        },
        body: JSON.stringify(input),
      },
    );
    if (!response.ok) throw new WalletHttpError(response.status);
  }
}

export const transferRequestClient = new TransferRequestClient();
