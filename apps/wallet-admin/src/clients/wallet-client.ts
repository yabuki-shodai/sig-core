import { ApiError } from "@/errors/api-error";
import {
  isTransactionId,
  parseWalletBalance,
  isSnapshot,
  type Snapshot,
  parseWalletTransactions,
} from "@/dto/wallet-balance-response";
import { config } from "@/configs/config";
import { parseWallet, parseWalletList, type Result, type Wallet } from "@/dto/wallet-response";
import { backendClient } from "./backend-client";
import { WalletError, walletMessage } from "@/errors/wallet-error";

export class WalletClient {
  async get(token: string): Promise<Result> {
    const response = await backendClient.fetch("/wallets", {
      method: "GET",
      headers: { Authorization: `Bearer ${token}`, "X-Bitcoin-Network": config.bitcoinNetwork },
    });

    const wallets: unknown = await response.json();
    const result = parseWalletList(wallets, config.bitcoinNetwork);
    if (result.error) console.error("[wallet-admin] GET /wallets", response.status);
    return result;
  }

  async getBalance(token: string, wallet: Wallet) {
    return this.read(token, wallet, "balance", parseWalletBalance);
  }

  async getTransactions(token: string, wallet: Wallet, after?: string) {
    if (after !== undefined && !isTransactionId(after)) return { error: WalletError.InvalidCursor };
    return this.read(token, wallet, "transactions", parseWalletTransactions, after);
  }

  private async read<T>(
    token: string,
    wallet: Wallet,
    resource: "balance" | "transactions",
    parse: (data: Snapshot) => T | null,
    after?: string,
  ): Promise<{ data: T; error?: never } | { error: WalletError; data?: never }> {
    try {
      const path = "/wallets/" + encodeURIComponent(wallet.id) + "/" + resource;
      const response = await backendClient.fetch(after ? path + "?after=" + after : path, {
        method: "GET",
        headers: { Authorization: "Bearer " + token },
      });
      const body: unknown = await response.json();
      if (!isSnapshot(body, config.bitcoinNetwork, wallet.address)) {
        return { error: WalletError.VerificationFailed };
      }
      const data = parse(body);
      return data === null ? { error: WalletError.InvalidResponse } : { data };
    } catch (error) {
      const message = walletMessage(error, "GET /wallets/:id/" + resource);
      if (resource === "transactions" && error instanceof ApiError && error.status === 400)
        return { error: WalletError.InvalidCursor };
      return { error: message };
    }
  }

  async register(token: string): Promise<Result> {
    const response = await backendClient.fetch("/wallets", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "X-Bitcoin-Network": config.bitcoinNetwork },
    });

    const wallet: unknown = await response.json();
    const result = parseWallet(wallet, config.bitcoinNetwork);
    if (result.error) console.error("[wallet-admin] POST /wallets", response.status);
    return result;
  }
}

export const walletClient = new WalletClient();
