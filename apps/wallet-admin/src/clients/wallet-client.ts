import { redirect, unstable_rethrow } from "next/navigation";
import {
  isTransactionId,
  parseWalletBalance,
  isSnapshot,
  parseWalletTransactions,
} from "@/dto/wallet-balance-response";
import { config } from "@/configs/config";
import { parseWallet, parseWalletList, type Result, type Wallet } from "@/dto/wallet-response";
import { backendClient } from "./backend-client";
import { WalletHttpError } from "@/errors/wallet-error";

export class WalletClient {
  async get(token: string): Promise<Result> {
    const response = await backendClient.fetch("/wallets", {
      method: "GET",
      headers: { Authorization: `Bearer ${token}`, "X-Bitcoin-Network": config.bitcoinNetwork },
    });
    if (!response.ok) throw new WalletHttpError(response.status);

    const wallets: unknown = await response.json();
    const result = parseWalletList(wallets, config.bitcoinNetwork);
    if (result.error) console.error("[wallet-admin] GET /wallets failed:", result.error);
    return result;
  }

  async getBalance(token: string, wallet: Wallet) {
    const data = await this.read(token, wallet, "balance");
    return data && parseWalletBalance(data);
  }

  async getTransactions(token: string, wallet: Wallet, after?: string) {
    if (after !== undefined && !isTransactionId(after)) return null;
    const path = after ? "transactions?after=" + after : "transactions";
    const data = await this.read(token, wallet, path);
    return data && parseWalletTransactions(data);
  }

  private async read(token: string, wallet: Wallet, resource: string) {
    try {
      const path = "/wallets/" + encodeURIComponent(wallet.id) + "/" + resource;
      const response = await backendClient.fetch(path, {
        method: "GET",
        headers: { Authorization: "Bearer " + token },
      });
      if (response.status === 401) redirect("/login");
      if (!response.ok) return null;
      const data: unknown = await response.json();
      return isSnapshot(data, config.bitcoinNetwork, wallet.address) ? data : null;
    } catch (error) {
      unstable_rethrow(error);
      return null;
    }
  }

  async register(token: string): Promise<Result> {
    const response = await backendClient.fetch("/wallets", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "X-Bitcoin-Network": config.bitcoinNetwork },
    });
    if (!response.ok) throw new WalletHttpError(response.status);

    const wallet: unknown = await response.json();
    const result = parseWallet(wallet, config.bitcoinNetwork);
    if (result.error) console.error("[wallet-admin] POST /wallets failed:", result.error);
    return result;
  }
}

export const walletClient = new WalletClient();
