"use client";

import { useState, type KeyboardEvent } from "react";
import { DataTable, StatusBadge } from "@/components/common";

const pending = [
  {
    id: "demo-approval-02",
    requestedAt: "2026/12/18 10:45",
    requester: "demo-operator",
    address: "demo-address-0002",
    amount: "0.00500000",
    status: "承認待ち",
  },
] as const;

const history = [
  {
    id: "demo-approval-01",
    processedAt: "2026/12/18 10:39",
    requester: "demo-operator",
    approver: "demo-admin",
    amount: "0.01000000",
    result: "承認済み",
  },
] as const;

const statusTone = {
  承認待ち: "warning",
  承認済み: "success",
  却下: "danger",
  取消済み: "neutral",
  期限切れ: "neutral",
} as const;

const tabs = [
  { id: "pending", label: "承認待ち" },
  { id: "history", label: "承認履歴" },
] as const;

export default function ApprovalTabs() {
  const [selected, setSelected] = useState(0);

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case "ArrowLeft":
        next = (index + tabs.length - 1) % tabs.length;
        break;
      case "ArrowRight":
        next = (index + 1) % tabs.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = tabs.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setSelected(next);
    document.getElementById(`approval-tab-${tabs[next].id}`)?.focus();
  }

  return (
    <section>
      <div role="tablist" aria-label="承認管理" className="mb-6 flex gap-6 border-b border-line">
        {tabs.map(({ id, label }, index) => (
          <button
            key={id}
            id={`approval-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={selected === index}
            aria-controls={`approval-panel-${id}`}
            tabIndex={selected === index ? 0 : -1}
            onClick={() => setSelected(index)}
            onKeyDown={(event) => navigate(event, index)}
            className="-mb-px rounded-none border-b-2 border-transparent px-1 py-3 text-muted hover:text-ink aria-selected:border-primary aria-selected:font-semibold aria-selected:text-primary"
          >
            {label}
          </button>
        ))}
      </div>

      <div
        id="approval-panel-pending"
        role="tabpanel"
        aria-labelledby="approval-tab-pending"
        hidden={selected !== 0}
        tabIndex={0}
      >
        <DataTable
          label="承認待ち"
          rows={pending}
          columns={[
            { key: "requestedAt", label: "申請日時", value: (row) => row.requestedAt },
            { key: "requester", label: "申請者", value: (row) => row.requester },
            {
              key: "address",
              label: "送金先",
              value: (row) => row.address,
              render: (row) => <code>{row.address}</code>,
            },
            { key: "amount", label: "金額（BTC）", align: "right", value: (row) => row.amount },
            {
              key: "status",
              label: "承認状況",
              value: (row) => row.status,
              render: (row) => (
                <StatusBadge tone={statusTone[row.status]}>{row.status}</StatusBadge>
              ),
            },
          ]}
        />
      </div>

      <div
        id="approval-panel-history"
        role="tabpanel"
        aria-labelledby="approval-tab-history"
        hidden={selected !== 1}
        tabIndex={0}
      >
        <DataTable
          label="承認履歴"
          rows={history}
          columns={[
            { key: "processedAt", label: "処理日時", value: (row) => row.processedAt },
            { key: "requester", label: "申請者", value: (row) => row.requester },
            { key: "approver", label: "承認者", value: (row) => row.approver },
            { key: "amount", label: "金額（BTC）", align: "right", value: (row) => row.amount },
            {
              key: "result",
              label: "結果",
              value: (row) => row.result,
              render: (row) => (
                <StatusBadge tone={statusTone[row.result]}>{row.result}</StatusBadge>
              ),
            },
          ]}
        />
      </div>
    </section>
  );
}
