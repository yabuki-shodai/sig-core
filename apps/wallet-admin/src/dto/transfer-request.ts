import type { BitcoinNetwork, TransferPlan, TransferStatus } from "types";

export type TransferInput = {
  destination: string;
  amount_sats: number;
  fee_rate_sat_vb: number;
};

export type TransferRequest = TransferInput & {
  id: string;
  wallet_id: string;
  requested_by: string;
  created_at: string;
  status: TransferStatus;
  signatures: Record<"A" | "B", "pending" | "signed" | "failed">;
  txid: string | null;
  broadcast_at: string | null;
  confirmations: number;
};

export const transferStatuses: Record<TransferStatus, string> = {
  pending: "申請済み",
  prepared: "送金案作成済み",
  awaiting_approval: "承認待ち",
  approved: "承認済み",
  rejected: "却下",
  signing: "署名中",
  signed: "署名済み",
  broadcasting: "送信中",
  broadcast_unknown: "送信結果不明",
  broadcast: "送信済み",
  confirmed: "着金確認済み",
  failed: "失敗",
};

export type TransferDetail = TransferRequest & {
  network: BitcoinNetwork;
  plan: Pick<TransferPlan, "id" | "fee_sats" | "change"> | null;
};

function positive(value: number) {
  return Number.isSafeInteger(value) && value > 0;
}

export function validRequest(row: TransferRequest, walletId: string) {
  return (
    row?.wallet_id === walletId &&
    typeof row.id === "string" &&
    /^[a-z0-9-]+$/i.test(row.id) &&
    typeof row.destination === "string" &&
    row.destination.length > 0 &&
    typeof row.requested_by === "string" &&
    positive(row.amount_sats) &&
    positive(row.fee_rate_sat_vb) &&
    typeof row.created_at === "string" &&
    Number.isFinite(Date.parse(row.created_at)) &&
    typeof row.status === "string" &&
    Object.hasOwn(transferStatuses, row.status) &&
    typeof row.signatures?.A === "string" &&
    Object.hasOwn(signatureLabels, row.signatures.A) &&
    typeof row.signatures?.B === "string" &&
    Object.hasOwn(signatureLabels, row.signatures.B) &&
    (row.txid === null ||
      (typeof row.txid === "string" && /^[0-9a-f]{64}$/.test(row.txid))) &&
    (row.broadcast_at === null ||
      (typeof row.broadcast_at === "string" &&
        Number.isFinite(Date.parse(row.broadcast_at)))) &&
    Number.isSafeInteger(row.confirmations) &&
    row.confirmations >= 0
  );
}

export function parseDetail(
  row: TransferRequest & { network: BitcoinNetwork; plan: TransferPlan | null },
  walletId: string,
  requestId: string,
  network: BitcoinNetwork,
): TransferDetail {
  if (
    !validRequest(row, walletId) ||
    row.id !== requestId ||
    row.network !== network
  )
    throw new SyntaxError("Invalid transfer request");
  const { plan } = row;
  if (row.status === "pending" && plan === null) return { ...row, plan: null };
  if (
    row.status === "pending" ||
    !plan ||
    plan.network !== network ||
    typeof plan.id !== "string" ||
    !plan.id ||
    !positive(plan.fee_sats) ||
    (plan.change !== null &&
      (typeof plan.change?.address !== "string" ||
        !plan.change.address ||
        !positive(plan.change.value_sats) ||
        !Number.isSafeInteger(plan.change.address_index) ||
        plan.change.address_index < 0))
  )
    throw new SyntaxError("Invalid transfer plan");
  return {
    ...row,
    plan: { id: plan.id, fee_sats: plan.fee_sats, change: plan.change },
  };
}

export const planOperations = {
  pending: "prepare",
  prepared: "submit",
  awaiting_approval: "sync",
  approved: "sign",
  signing: "sign",
} as const;

export type PlanOperation =
  (typeof planOperations)[keyof typeof planOperations];

export function planOperation(
  status: TransferStatus,
  admin: boolean,
): PlanOperation | null {
  if (!admin) return null;
  if (
    status === "pending" ||
    status === "prepared" ||
    status === "awaiting_approval" ||
    status === "approved" ||
    status === "signing"
  )
    return planOperations[status];
  return null;
}

const signatureLabels = {
  pending: "署名待ち",
  signed: "署名済み",
  failed: "署名失敗",
} as const;

export function signatureProgress({ status, signatures }: TransferRequest) {
  if (["pending", "prepared", "awaiting_approval", "rejected"].includes(status))
    return null;
  const count =
    Number(signatures.A === "signed") + Number(signatures.B === "signed");
  return {
    progress: count + " / 2",
    signerA: signatureLabels[signatures.A],
    signerB: signatureLabels[signatures.B],
  };
}
