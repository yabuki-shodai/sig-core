import { config } from "@/configs/config";
import {
  parseDetail,
  validRequest,
  type PlanOperation,
  type TransactionOperation,
  type TransferInput,
  type TransferRequest,
} from "@/dto/transfer-request";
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
    const rows: TransferRequest[] = await response.json();
    if (!Array.isArray(rows) || !rows.every((row) => validRequest(row, walletId)))
      throw new SyntaxError("Invalid transfer request list");
    return rows;
  }

  async detail(token: string, walletId: string, requestId: string) {
    const response = await backendClient.fetch(
      `/wallets/${encodeURIComponent(walletId)}/transfer-requests/${encodeURIComponent(requestId)}`,
      { method: "GET", headers: { Authorization: `Bearer ${token}` } },
    );
    return parseDetail(await response.json(), walletId, requestId, config.bitcoinNetwork);
  }

  async updatePlan(
    token: string,
    walletId: string,
    requestId: string,
    operation: PlanOperation | TransactionOperation,
  ) {
    await backendClient.fetch(
      `/wallets/${encodeURIComponent(walletId)}/transfer-requests/${encodeURIComponent(requestId)}/${operation}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Bitcoin-Network": config.bitcoinNetwork,
        },
      },
    );
  }

  async create(token: string, walletId: string, input: TransferInput) {
    await backendClient.fetch(`/wallets/${encodeURIComponent(walletId)}/transfer-requests`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "X-Bitcoin-Network": config.bitcoinNetwork,
      },
      body: JSON.stringify(input),
    });
  }
}

export const transferRequestClient = new TransferRequestClient();
