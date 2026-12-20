"use client";

import { DataTable, StatusBadge } from "@/components/common";

const mfaTones = { 有効: "success", 無効: "warning", 未確認: "neutral" } as const;
const accountTones = {
  有効: "success",
  無効: "neutral",
  ロック中: "danger",
  未確認: "neutral",
} as const;

type UserRow = {
  id: string;
  role: string;
  mfa: keyof typeof mfaTones;
  lastLogin: string;
  status: keyof typeof accountTones;
};

const rows: UserRow[] = [
  {
    id: "demo-admin",
    role: "管理者",
    mfa: "未確認",
    lastLogin: "2026/12/18 10:30",
    status: "未確認",
  },
];

export default function UserTable() {
  return (
    <DataTable
      label="ユーザー管理"
      rows={rows}
      columns={[
        { key: "id", label: "ユーザーID", rowHeader: true, value: (row) => row.id },
        {
          key: "role",
          label: "ロール",
          value: (row) => row.role,
          render: ({ role }) => (
            <StatusBadge tone={role === "管理者" ? "primary" : "neutral"}>{role}</StatusBadge>
          ),
        },
        {
          key: "mfa",
          label: "多要素認証（MFA）",
          value: (row) => row.mfa,
          render: ({ mfa }) => <StatusBadge tone={mfaTones[mfa]}>{mfa}</StatusBadge>,
        },
        { key: "lastLogin", label: "最終ログイン", value: (row) => row.lastLogin },
        {
          key: "status",
          label: "アカウント状態",
          value: (row) => row.status,
          render: ({ status }) => <StatusBadge tone={accountTones[status]}>{status}</StatusBadge>,
        },
      ]}
    />
  );
}
