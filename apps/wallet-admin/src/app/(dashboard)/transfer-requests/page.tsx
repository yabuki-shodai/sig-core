import { authClient } from "@/clients/auth-client";
import { transferRequestClient } from "@/clients/transfer-request-client";
import { walletClient } from "@/clients/wallet-client";
import { EmptyState, ErrorState, ListPanel, PageHeader, ReloadButton } from "@/components/common";
import TransferForm from "@/components/transfer-requests/transfer-form";
import { signatureProgress, transferStatuses, transferProgress } from "@/dto/transfer-request";
import { config } from "@/configs/config";
import { requireAccessToken } from "@/cookies";
import { handleCurrentUserError } from "@/errors/auth-error";
import { handleWalletError, walletMessage } from "@/errors/wallet-error";
import { formatBtc } from "@/utils/bitcoin";
import { japanTime } from "@/utils/date-time";

export const metadata = { title: "送金申請 | SigCore" };

export default async function Page() {
  const token = await requireAccessToken();
  const user = await authClient.getCurrentUser(token).catch(handleCurrentUserError);
  if (typeof user === "string")
    return <ErrorState title="送金申請を表示できません" message={user} />;
  const { wallet, error } = await walletClient.get(token).catch((e) => handleWalletError(e, "GET"));
  if (error) return <ErrorState title="送金申請を表示できません" message={error} />;
  if (!wallet)
    return (
      <EmptyState
        title="ウォレット未登録"
        description="ウォレットを登録すると送金申請を利用できます。"
      />
    );
  const rows = await transferRequestClient
    .list(token, wallet.id)
    .catch((e) => walletMessage(e, "GET /wallets/:id/transfer-requests"));
  if (typeof rows === "string")
    return <ErrorState title="申請一覧を取得できません" message={rows} />;
  return (
    <>
      <PageHeader title="送金申請">
        <ReloadButton />
      </PageHeader>
      <div className="grid gap-6">
        {user.admin && <TransferForm walletId={wallet.id} network={config.bitcoinNetwork} />}
        <ListPanel
          title="申請一覧"
          emptyState={<EmptyState title="送金申請はありません" />}
          rows={rows.map((row) => ({
            id: row.id,
            date: japanTime.format(Date.parse(row.created_at)),
            user: row.requested_by,
            destination: row.destination,
            amount: formatBtc(row.amount_sats),
            rate: row.fee_rate_sat_vb,
            status: transferStatuses[row.status],
            progress: signatureProgress(row)?.progress ?? "—",
            ...transferProgress(row),
            broadcastAt: row.broadcast_at ? japanTime.format(Date.parse(row.broadcast_at)) : "—",
            txid: row.txid ?? "—",
            href: `/transfer-requests/${row.id}`,
          }))}
          columns={[
            { key: "date", label: "申請日時（日本時間）", hrefKey: "href" },
            { key: "user", label: "申請者" },
            { key: "amount", label: "送金額（BTC）", align: "right" },
            { key: "rate", label: "手数料率（sat/vB）", align: "right" },
            { key: "status", label: "状態" },
            { key: "approval", label: "業務承認" },
            { key: "progress", label: "署名進捗" },
            { key: "broadcast", label: "送信状況" },
            { key: "confirmations", label: "承認数" },
            { key: "broadcastAt", label: "送信確認日時（日本時間）" },
            { key: "txid", label: "取引ID", mono: true },
            { key: "destination", label: "送金先アドレス", mono: true },
            { key: "id", label: "申請ID", mono: true },
          ]}
        />
      </div>
    </>
  );
}
