"use client";

import { useActionState } from "react";
import { updatePlan } from "@/app/(dashboard)/transfer-requests/actions";

import type { PlanOperation } from "@/dto/transfer-request";

const labels = {
  prepare: ["送金案を作成", "入力を予約し、手数料とお釣りを計算します。"],
  submit: ["承認を依頼", "送金先、金額、手数料、送金案IDを確認してから承認を依頼してください。"],
  sign: ["署名を依頼", "未取得の署名を依頼し、両署名を検証して取引を確定します。"],
  sync: ["承認結果を同期", "承認サービスに保存された最新の判断を確認します。"],
} as const;

export default function PlanForm({
  walletId,
  requestId,
  operation,
}: {
  walletId: string;
  requestId: string;
  operation: PlanOperation;
}) {
  const [error, run, pending] = useActionState(
    updatePlan.bind(null, walletId, requestId, operation),
    null,
  );
  const [label, description] = labels[operation];
  return (
    <form action={run} className="mt-4 grid justify-items-start gap-3">
      <p className="text-muted">
        {description}
        この操作でBTCは送金されません。
      </p>
      <button className="primary" disabled={pending}>
        {pending ? "処理中…" : label}
      </button>
      {!pending && error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
