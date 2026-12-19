import type { Result } from "@/dto/wallet-response";

function failure(error: string): Result {
  return { wallet: null, error };
}

export async function loadWallet(method: "GET" | "POST"): Promise<Result> {
  const register = method === "POST";
  const token = register ? process.env.WALLET_ADMIN_TOKEN : process.env.WALLET_READ_TOKEN;
  const base = process.env.WALLET_SERVER_URL;
  if (!base || !token) return failure("接続先と API トークンを設定してください。");
  try {
    const response = await fetch(new URL("/wallets", base), {
      method,
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 401)
      return failure("API の認証に失敗しました。トークンを確認してください。");
    if (response.status === 409)
      return failure(
        "鍵情報またはアドレスを検証できません。Signer の初期化と設定を確認してください。",
      );
    if (response.status === 503) return failure("Signer の設定と接続状況を確認してください。");
    if (!response.ok) return failure("ウォレット API でエラーが発生しました。");
    const data = await response.json();
    if (!register && Array.isArray(data) && data.length === 0) return { wallet: null };
    const item = register ? data : Array.isArray(data) && data.length === 1 && data[0];
    if (
      item?.network !== "testnet" ||
      item.threshold !== 2 ||
      item.signer_count !== 2 ||
      typeof item.id !== "string" ||
      !item.id ||
      typeof item.first_receive_address !== "string" ||
      !/^tb1q[02-9ac-hj-np-z]{58}$/.test(item.first_receive_address)
    )
      return failure("ウォレット情報の形式が正しくありません。");
    return { wallet: { id: item.id, address: item.first_receive_address } };
  } catch {
    return failure("ウォレット情報を取得できません。接続先を確認して再読み込みしてください。");
  }
}
