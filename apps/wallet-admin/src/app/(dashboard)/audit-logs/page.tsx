import { ListPanel } from "@/components/common";
import AuthenticatedPage from "@/components/common/layout/authenticated-page";

export const metadata = { title: "監査ログ | SigCore" };

export default function Page() {
  return (
    <AuthenticatedPage title="監査ログ">
      <ListPanel
        rows={[
          {
            id: "demo-log-01",
            timestamp: "2026/12/18 10:39",
            user: "demo-admin",
            action: "送金承認",
            target: "demo-approval-01",
            result: "成功",
          },
        ]}
        title="操作履歴"
        columns={[
          { key: "timestamp", label: "日時" },
          { key: "user", label: "ユーザー" },
          { key: "action", label: "操作" },
          { key: "target", label: "対象" },
          { key: "result", label: "結果" },
        ]}
      />
    </AuthenticatedPage>
  );
}
