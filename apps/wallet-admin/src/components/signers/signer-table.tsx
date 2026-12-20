"use client";

import { KeyRound } from "lucide-react";
import { DataTable, RegistrationBadge } from "@/components/common";

export default function SignerTable({ registered }: { registered: boolean }) {
  const rows = ["A", "B"].map((id) => ({
    id,
    name: "Signer " + id,
    registered,
    health: "未確認",
  }));

  return (
    <DataTable
      label="署名者"
      rows={rows}
      columns={[
        {
          key: "name",
          label: "署名者名",
          value: (row) => row.name,
          rowHeader: true,
          render: (row) => (
            <span className="flex items-center gap-2">
              <KeyRound size={16} className="text-muted" />
              {row.name}
            </span>
          ),
        },
        {
          key: "registered",
          label: "登録状態",
          value: (row) => (row.registered ? "登録済み" : "未登録"),
          render: (row) => <RegistrationBadge registered={row.registered} />,
        },
        { key: "health", label: "稼働状態", value: (row) => row.health },
      ]}
    />
  );
}
