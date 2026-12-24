import type { TransferPlan } from "./transfer-plan.ts";

export type ApprovalTarget = {
  request_id: string;
  wallet_id: string;
  requested_by: string;
  destination: string;
  amount_sats: number;
  fee_rate_sat_vb: number;
  plan: TransferPlan;
};

export type ApprovalDecision = {
  username: string;
  decision: "approve" | "reject";
  decided_at: string;
};

export type ApprovalRecord = ApprovalTarget & {
  status: "pending" | "approved" | "rejected";
  decisions: ApprovalDecision[];
};
