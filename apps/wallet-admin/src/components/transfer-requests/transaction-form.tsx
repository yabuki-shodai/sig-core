"use client";

import { useActionState } from "react";
import { updateTransaction } from "@/app/(dashboard)/transfer-requests/actions";
import type { TransactionOperation } from "@/dto/transfer-request";

export default function TransactionForm({
  walletId,
  requestId,
  txid,
  operation,
}: {
  walletId: string;
  requestId: string;
  txid: string;
  operation: TransactionOperation;
}) {
  const [error, run, pending] = useActionState(
    updateTransaction.bind(null, walletId, requestId, txid, operation),
    null,
  );
  const sending = operation === "broadcast";
  return (
    <form action={run} className="mt-4 grid justify-items-start gap-3">
      {sending && (
        <label className="flex items-center gap-2">
          <input type="checkbox" name="confirmed" value="yes" required disabled={pending} />
          ネットワーク、送金先、送金額、手数料、取引IDを確認しました。
        </label>
      )}
      <button className="primary" disabled={pending || (sending && !!error)}>
        {pending ? "処理中…" : sending ? "Bitcoinネットワークへ送信" : "送信状況を照会"}
      </button>
      {!pending && error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
