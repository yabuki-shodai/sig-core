import { ArrowLeftRight } from "lucide-react";
import { EmptyState, ListPanel } from "@/components/common";
import AuthenticatedPage from "@/components/common/layout/authenticated-page";

export const metadata = { title: "トランザクション | SigCore" };

export default function Page() {
  return (
    <AuthenticatedPage title="トランザクション">
      <ListPanel
        rows={[
          {
            id: "demo-tx-0001",
            timestamp: "2026/12/18 10:25",
            type: "入金",
            amount: "0.02500000",
            confirmations: 6,
            status: "確定",
          },
        ]}
        emptyState={
          <EmptyState
            icon={ArrowLeftRight}
            title="トランザクションはありません"
            description="入出金が行われると、ここに履歴が表示されます。"
          />
        }
        title="入出金履歴"
        columns={[
          { key: "timestamp", label: "日時" },
          { key: "type", label: "種別" },
          { key: "id", label: "トランザクションID", mono: true },
          { key: "amount", label: "金額（BTC）", align: "right" },
          { key: "confirmations", label: "承認数", align: "right" },
          { key: "status", label: "状態" },
        ]}
      />
    </AuthenticatedPage>
  );
}
