import { transferRequestClient } from "@/clients/transfer-request-client";
import { walletClient } from "@/clients/wallet-client";
import ApprovalTabs from "@/components/approvals/approval-tabs";
import { EmptyState, ErrorState, PageHeader, ReloadButton } from "@/components/common";
import { requireAccessToken } from "@/cookies";
import { handleWalletError, walletMessage } from "@/errors/wallet-error";

export const metadata = { title: "承認管理 | SigCore" };

export default async function Page() {
  const token = await requireAccessToken();
  const { wallet, error } = await walletClient.get(token).catch((e) => handleWalletError(e, "GET"));
  if (error) return <ErrorState title="承認管理を表示できません" message={error} />;
  if (!wallet) return <EmptyState title="ウォレット未登録" />;
  const rows = await transferRequestClient
    .list(token, wallet.id)
    .catch((e) => walletMessage(e, "GET /wallets/:id/transfer-requests"));
  if (typeof rows === "string")
    return <ErrorState title="申請一覧を取得できません" message={rows} />;
  return (
    <>
      <PageHeader title="承認管理">
        <ReloadButton />
      </PageHeader>
      <ApprovalTabs
        rows={rows
          .filter(({ status }) => status !== "pending" && status !== "prepared")
          .map(({ id, status, created_at, requested_by, amount_sats, destination }) => ({
            id,
            status,
            created_at,
            requested_by,
            amount_sats,
            destination,
          }))}
      />
    </>
  );
}
