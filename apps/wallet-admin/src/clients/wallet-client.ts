import { config } from "@/configs/config";
import { parseWallet, parseWalletList, type Result } from "@/dto/wallet-response";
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
