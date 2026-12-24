import Link from "next/link";
import { authClient } from "@/clients/auth-client";
import { transferRequestClient } from "@/clients/transfer-request-client";
import { walletClient } from "@/clients/wallet-client";
import {
  DetailPanel,
  ErrorState,
  PageHeader,
  ReloadButton,
  SectionPanel,
} from "@/components/common";
import TransactionForm from "@/components/transfer-requests/transaction-form";
import PlanForm from "@/components/transfer-requests/plan-form";
import { requireAccessToken } from "@/cookies";
import {
  transferStatuses,
  planOperation,
  signatureProgress,
  transactionOperation,
  transferProgress,
} from "@/dto/transfer-request";
import { handleCurrentUserError } from "@/errors/auth-error";
import { handleWalletError, walletMessage } from "@/errors/wallet-error";
import { formatBtc } from "@/utils/bitcoin";
import { japanTime } from "@/utils/date-time";

export const metadata = { title: "送金申請の詳細 | SigCore" };

export default async function Page({ params }: { params: Promise<{ requestId: string }> }) {
  const token = await requireAccessToken();
  const { requestId } = await params;
  const user = await authClient.getCurrentUser(token).catch(handleCurrentUserError);
  if (typeof user === "string") return <ErrorState title="申請を表示できません" message={user} />;
  const { wallet, error } = await walletClient.get(token).catch((e) => handleWalletError(e, "GET"));
  if (!wallet)
    return <ErrorState title="申請を表示できません" message={error ?? "ウォレット未登録です。"} />;
  const row = await transferRequestClient
    .detail(token, wallet.id, requestId)
    .catch((e) => walletMessage(e, "GET /wallets/:id/transfer-requests/:requestId"));
  if (typeof row === "string") return <ErrorState title="申請を取得できません" message={row} />;
  const { plan } = row;
  const signatures = signatureProgress(row);
  const transaction = transactionOperation(row, user.admin === true);
  const progress = transferProgress(row);
  const operation = planOperation(row.status, user.admin === true);
  return (
    <>
      <PageHeader title="送金申請の詳細">
        <Link className="underline" href="/transfer-requests">
          申請一覧に戻る
        </Link>
        <ReloadButton />
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-2">
        <DetailPanel
          title="申請内容"
          rows={[
            ["状態", transferStatuses[row.status]],
            ["業務承認", progress.approval],
            ["ネットワーク", row.network === "mainnet" ? "Bitcoin Mainnet" : "Bitcoin Testnet"],
            [
              "送金先",
              <code key="destination" className="break-all">
                {row.destination}
              </code>,
            ],
            ["送金額", formatBtc(row.amount_sats) + " BTC"],
            ["手数料率", row.fee_rate_sat_vb + " sat/vB"],
            ["申請者", row.requested_by],
            ["申請日時（日本時間）", japanTime.format(Date.parse(row.created_at))],
            [
              "申請ID",
              <code key="id" className="break-all">
                {row.id}
              </code>,
            ],
          ]}
        />
        {plan ? (
          <DetailPanel
            title="送金案"
            rows={[
              ["手数料総額", plan.fee_sats.toLocaleString("ja-JP") + " sat"],
              ["お釣り", plan.change ? formatBtc(plan.change.value_sats) + " BTC" : "なし"],
              [
                "お釣りアドレス",
                plan.change && (
                  <code key="change" className="break-all">
                    {plan.change.address}
                  </code>
                ),
              ],
              [
                "送金案ID",
                <code key="plan" className="break-all">
                  {plan.id}
                </code>,
              ],
            ]}
          />
        ) : (
          <SectionPanel title="送金案">
            <p className="mt-4 text-muted">送金案は未作成です。</p>
          </SectionPanel>
        )}
      </div>
      {signatures && (
        <DetailPanel
          title="署名進捗"
          rows={[
            ["取得済み", signatures.progress],
            ["Signer A", signatures.signerA],
            ["Signer B", signatures.signerB],
          ]}
        />
      )}
      <DetailPanel
        title="送信状況"
        rows={[
          ["送信", progress.broadcast],
          [
            "取引ID",
            row.txid && (
              <code key="txid" className="break-all">
                {row.txid}
              </code>
            ),
          ],
          [
            "送信確認日時（日本時間）",
            row.broadcast_at ? japanTime.format(Date.parse(row.broadcast_at)) : "—",
          ],
          ["承認数", progress.confirmations],
        ]}
      />
      {(row.status === "broadcast_unknown" || row.status === "broadcasting") && (
        <p role="status" className="text-danger">
          {user.admin
            ? "再送せず、再読み込みして取引IDで送信状況を照会してください。"
            : "管理者に取引IDでの照会を依頼してください。"}
        </p>
      )}
      {row.txid && transaction && (
        <TransactionForm
          key={row.status}
          walletId={wallet.id}
          requestId={row.id}
          txid={row.txid}
          operation={transaction}
        />
      )}
      {operation && (
        <PlanForm key={row.status} walletId={wallet.id} requestId={row.id} operation={operation} />
      )}
    </>
  );
}
