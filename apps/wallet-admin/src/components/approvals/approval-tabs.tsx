"use client";

import { useState, type KeyboardEvent } from "react";
import { DataTable, StatusBadge } from "@/components/common";

import Link from "next/link";
import { transferStatuses, type TransferRequest } from "@/dto/transfer-request";
import { formatBtc } from "@/utils/bitcoin";
import { japanTime } from "@/utils/date-time";

type Row = Pick<
  TransferRequest,
  "id" | "status" | "requested_by" | "created_at" | "amount_sats" | "destination"
>;

const tabs = [
  { id: "pending", label: "承認待ち" },
  { id: "history", label: "承認履歴" },
] as const;

export default function ApprovalTabs({ rows }: { rows: Row[] }) {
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

      {tabs.map(({ id, label }, index) => (
        <div
          key={id}
          id={`approval-panel-${id}`}
          role="tabpanel"
          aria-labelledby={`approval-tab-${id}`}
          hidden={selected !== index}
          tabIndex={0}
        >
          <DataTable
            label={label}
            rows={rows.filter((row) => (row.status === "awaiting_approval") === (id === "pending"))}
            columns={[
              {
                key: "date",
                label: "申請日時（日本時間）",
                value: (row) => row.created_at,
                render: (row) => (
                  <Link className="font-medium underline" href={`/transfer-requests/${row.id}`}>
                    {japanTime.format(Date.parse(row.created_at))}
                  </Link>
                ),
              },
              { key: "requester", label: "申請者", value: (row) => row.requested_by },
              {
                key: "amount",
                label: "金額（BTC）",
                align: "right",
                value: (row) => formatBtc(row.amount_sats),
              },
              {
                key: "status",
                label: "状態",
                value: (row) => transferStatuses[row.status],
                render: (row) => (
                  <StatusBadge
                    tone={
                      row.status === "awaiting_approval"
                        ? "warning"
                        : row.status === "rejected" || row.status === "failed"
                          ? "danger"
                          : "neutral"
                    }
                  >
                    {transferStatuses[row.status]}
                  </StatusBadge>
                ),
              },
              {
                key: "destination",
                label: "送金先",
                value: (row) => row.destination,
                render: (row) => <code>{row.destination}</code>,
              },
            ]}
          />
        </div>
      ))}
    </section>
  );
}
