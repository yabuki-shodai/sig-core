"use client";

import { useActionState } from "react";
import { updatePlan } from "@/app/(dashboard)/transfer-requests/actions";

export default function PlanForm({
  walletId,
  requestId,
  operation,
}: {
  walletId: string;
  requestId: string;
  operation: "prepare" | "submit";
}) {
  const [error, run, pending] = useActionState(
    updatePlan.bind(null, walletId, requestId, operation),
    null,
  );
  const prepare = operation === "prepare";
  return (
    <form action={run} className="mt-4 grid justify-items-start gap-3">
      <p className="text-muted">
        {prepare
          ? "入力を予約し、手数料とお釣りを計算します。"
          : "送金先、金額、手数料、送金案IDを確認してから承認を依頼してください。"}
        この操作でBTCは送金されません。
      </p>
      <button className="primary" disabled={pending}>
        {pending ? "処理中…" : prepare ? "送金案を作成" : "承認を依頼"}
      </button>
      {!pending && error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
