"use client";

import { useActionState } from "react";
import { submitTransfer } from "@/app/(dashboard)/transfer-requests/actions";
import { SectionPanel } from "@/components/common";

export default function TransferForm({
  walletId,
  network,
}: {
  walletId: string;
  network: "testnet" | "mainnet";
}) {
  const [state, submit, pending] = useActionState(async (_previous: unknown, form: FormData) => {
    const error = await submitTransfer(walletId, form);
    return { error, values: error ? form : null };
  }, null);
  const input = "mt-1 w-full rounded-md border border-line bg-white px-3 py-2 font-normal";
  return (
    <SectionPanel title="新規送金申請">
      <form action={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="font-medium sm:col-span-2">
          送金先アドレス（Bitcoin {network === "mainnet" ? "Mainnet" : "Testnet"}）
          <input
            className={input + " font-mono"}
            name="destination"
            required
            autoComplete="off"
            spellCheck={false}
            defaultValue={String(state?.values?.get("destination") ?? "")}
          />
        </label>
        <label className="font-medium">
          送金額（BTC）
          <input
            className={input}
            name="amount"
            inputMode="decimal"
            placeholder="0.00000000"
            required
            defaultValue={String(state?.values?.get("amount") ?? "")}
          />
        </label>
        <label className="font-medium">
          手数料率（sat/vB）
          <input
            className={input}
            name="rate"
            inputMode="numeric"
            required
            defaultValue={String(state?.values?.get("rate") ?? "")}
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
          <p className="text-muted">申請内容を保存します。この操作でBTCは送金されません。</p>
          <button type="submit" disabled={pending} className="primary">
            {pending ? "申請中…" : "送金を申請"}
          </button>
        </div>
        {state &&
          !pending &&
          (state.error ? (
            <p role="alert" className="text-danger sm:col-span-2">
              {state.error}
            </p>
          ) : (
            <p role="status" className="text-success sm:col-span-2">
              送金申請を登録しました。
            </p>
          ))}
      </form>
    </SectionPanel>
  );
}
