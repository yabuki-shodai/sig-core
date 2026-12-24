export function origin(value: string | undefined, local = false) {
  const url = new URL(value ?? "");
  const localhost = ["localhost", "127.0.0.1"].includes(url.hostname);
  if (
    (url.protocol !== "https:" &&
      !(local && localhost && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    url.href !== url.origin + "/"
  ) {
    throw new Error("接続先の設定を確認してください");
  }
  return url.origin;
}

export function approvalRequest(
  path: string,
  token: string,
  init?: RequestInit,
) {
  const base = origin(process.env.APPROVAL_API_ORIGIN, true);
  const url = new URL(path, base);
  if (url.origin !== base) throw new Error("承認APIの接続先が不正です");
  const headers = new Headers(init?.headers);
  headers.set("Authorization", "Bearer " + token);
  return fetch(url, {
    ...init,
    headers,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
}

export async function getSession(token: string) {
  const response = await approvalRequest("/session", token);
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error("認証状態を確認できません");
  const data = await response.json();
  if (typeof data?.username !== "string" || !data.username.trim()) {
    throw new Error("承認APIの応答が不正です");
  }
  // 承認APIで検証済みの有効期限を画面の再読み込みに使う。
  const expiresAt =
    JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).exp *
    1000;
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) return null;
  return { username: data.username as string, expiresAt };
}
