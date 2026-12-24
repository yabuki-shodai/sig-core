"use client";

import { useActionState } from "react";
import { prepareTransfer } from "@/app/(dashboard)/transfer-requests/actions";

export default function PrepareForm({
  walletId,
  requestId,
}: {
  walletId: string;
  requestId: string;
}) {
  const [error, prepare, pending] = useActionState(
    async () => prepareTransfer(walletId, requestId),
    null,
  );
  return (
    <form action={prepare} className="mt-4 grid justify-items-start gap-3">
      <p className="text-muted">
        入力を予約し、手数料とお釣りを計算します。この操作でBTCは送金されません。
      </p>
      <button className="primary" disabled={pending}>
        {pending ? "作成中…" : "送金案を作成"}
      </button>
      {!pending && error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
