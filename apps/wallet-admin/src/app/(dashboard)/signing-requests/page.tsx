import { ListPanel } from "@/components/common";
import AuthenticatedPage from "@/components/common/layout/authenticated-page";

export const metadata = { title: "署名リクエスト | SigCore" };

export default function Page() {
  return (
    <AuthenticatedPage title="署名リクエスト">
      <ListPanel
        rows={[
          {
            id: "demo-req-0001",
            requestedAt: "2026/12/18 10:40",
            wallet: "demo-wallet-01",
            progress: "1 / 2",
            result: "署名待ち",
          },
        ]}
        title="署名要求一覧"
        columns={[
          { key: "requestedAt", label: "要求日時" },
          { key: "id", label: "リクエストID", mono: true },
          { key: "wallet", label: "ウォレット" },
          { key: "progress", label: "署名進捗" },
          { key: "result", label: "処理結果" },
        ]}
      />
    </AuthenticatedPage>
  );
}
