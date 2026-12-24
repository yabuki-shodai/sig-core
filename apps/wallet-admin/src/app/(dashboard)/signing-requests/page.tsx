import { transferRequestClient } from "@/clients/transfer-request-client";
import { walletClient } from "@/clients/wallet-client";
import { signatureProgress, transferStatuses } from "@/dto/transfer-request";
import {
  EmptyState,
  ErrorState,
  ListPanel,
  PageHeader,
  ReloadButton,
} from "@/components/common";
import { requireAccessToken } from "@/cookies";
import { handleWalletError, walletMessage } from "@/errors/wallet-error";

export const metadata = { title: "署名リクエスト | SigCore" };

export default async function Page() {
  const token = await requireAccessToken();
  const { wallet, error } = await walletClient
    .get(token)
    .catch((e) => handleWalletError(e, "GET"));
  if (error)
    return (
      <ErrorState title="署名リクエストを表示できません" message={error} />
    );
  if (!wallet) return <EmptyState title="ウォレット未登録" />;
  const rows = await transferRequestClient
    .list(token, wallet.id)
    .catch((e) => walletMessage(e, "GET /wallets/:id/transfer-requests"));
  if (typeof rows === "string")
    return <ErrorState title="申請一覧を取得できません" message={rows} />;
  return (
    <>
      <PageHeader title="署名リクエスト">
        <ReloadButton />
      </PageHeader>
      <ListPanel
        title="署名要求一覧"
        emptyState={<EmptyState title="署名リクエストはありません" />}
        rows={rows.flatMap((row) => {
          const signatures = signatureProgress(row);
          if (!signatures) return [];
          return [
            {
              id: row.id,
              href: `/transfer-requests/${row.id}`,
              ...signatures,
              status: transferStatuses[row.status],
            },
          ];
        })}
        columns={[
          { key: "id", label: "申請ID", mono: true, hrefKey: "href" },
          { key: "progress", label: "署名進捗" },
          { key: "signerA", label: "Signer A" },
          { key: "signerB", label: "Signer B" },
          { key: "status", label: "申請状態" },
        ]}
      />
    </>
  );
}
