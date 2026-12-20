"use client";

import { KeyRound, Wallet, type LucideIcon } from "lucide-react";
import { DataTable, StatusBadge } from "@/components/common";

const statusTones = {
  正常: "success",
  一部障害: "warning",
  停止: "danger",
  メンテナンス中: "primary",
  未確認: "neutral",
} as const;

type Service = {
  id: string;
  name: string;
  icon: LucideIcon;
  status?: keyof typeof statusTones;
  responseMs?: number;
  lastCheckedAt?: string;
};

const services: Service[] = [
  { id: "wallet-api", name: "Wallet API", icon: Wallet },
  { id: "signer-a", name: "Signer A", icon: KeyRound },
  { id: "signer-b", name: "Signer B", icon: KeyRound },
];

export default function ServiceTable() {
  return (
    <DataTable
      label="サービス一覧"
      rows={services}
      columns={[
        {
          key: "name",
          label: "サービス名",
          rowHeader: true,
          value: (row) => row.name,
          render: ({ icon: Icon, name }) => (
            <span className="flex items-center gap-2">
              <Icon size={16} className="text-muted" aria-hidden />
              {name}
            </span>
          ),
        },
        {
          key: "status",
          label: "稼働状態",
          value: (row) => row.status ?? "未確認",
          render: ({ status = "未確認" }) => (
            <StatusBadge tone={statusTones[status]}>{status}</StatusBadge>
          ),
        },
        {
          key: "responseMs",
          label: "応答時間",
          align: "right",
          value: ({ responseMs }) => (responseMs == null ? "—" : `${responseMs} ms`),
        },
        {
          key: "lastCheckedAt",
          label: "最終確認日時",
          value: (row) => row.lastCheckedAt ?? "—",
        },
      ]}
    />
  );
}
