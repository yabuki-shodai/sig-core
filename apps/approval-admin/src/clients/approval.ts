import type { ApprovalRecord } from "types";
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

export type Review = Omit<ApprovalRecord, "plan"> & {
  plan: Omit<ApprovalRecord["plan"], "inputs" | "psbt">;
};

export function isId(id: unknown): id is string {
  return typeof id === "string" && /^[a-zA-Z0-9-]+$/.test(id);
}

function validReview(record: Review) {
  const plan = record?.plan;
  return (
    isId(record?.request_id) &&
    isId(plan?.id) &&
    ["mainnet", "testnet"].includes(plan.network) &&
    ["pending", "approved", "rejected"].includes(record.status) &&
    [record.destination, record.requested_by, record.wallet_id].every(
      (value) => typeof value === "string" && value.trim(),
    ) &&
    [record.amount_sats, record.fee_rate_sat_vb, plan.fee_sats].every(
      (value) => Number.isSafeInteger(value) && value > 0,
    ) &&
    (plan.change === null ||
      (typeof plan.change?.address === "string" &&
        plan.change.address.length > 0 &&
        Number.isSafeInteger(plan.change.value_sats) &&
        plan.change.value_sats > 0)) &&
    Array.isArray(record.decisions) &&
    record.decisions.every(
      (entry) =>
        typeof entry?.username === "string" &&
        ["approve", "reject"].includes(entry.decision) &&
        Number.isFinite(Date.parse(entry.decided_at)),
    )
  );
}

export async function loadReviews(
  token: string,
  request?: string,
  plan?: string,
) {
  const detail = request !== undefined || plan !== undefined;
  if (detail && (!isId(request) || !isId(plan)))
    return { error: "missing" } as const;
  const response = await approvalRequest(
    detail ? "/approvals/" + request + "/" + plan : "/approvals",
    token,
  );
  if (response.status === 401 || response.status === 403)
    return { error: "session" } as const;
  if (response.status === 404) return { error: "missing" } as const;
  if (!response.ok) throw new Error("承認依頼を取得できません");
  const data = await response.json();
  const records: Review[] = detail ? [data] : data;
  if (
    !Array.isArray(records) ||
    !records.every(validReview) ||
    (detail &&
      (records[0].request_id !== request || records[0].plan.id !== plan)) ||
    (!detail && records.some((record) => record.status !== "pending"))
  )
    throw new Error("承認依頼の応答が不正です");
  return { records };
}
