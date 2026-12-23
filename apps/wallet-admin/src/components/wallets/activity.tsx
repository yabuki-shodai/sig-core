import { config } from "@/configs/config";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import { backendClient } from "@/clients/backend-client";
import { DetailPanel, EmptyState, ErrorState, ListPanel } from "@/components/common";
import type { Wallet } from "@/dto/wallet-response";
import RefreshActivity from "./refresh-activity";

type Entry = { txid: string; confirmations: number };
type Activity = {
  network: string;
  address: string;
  checked_at: string;
  confirmed_sats: number;
  pending_sats: number;
  total_sats: number;
  utxos: (Entry & { vout: number; value_sats: number })[];
  transactions: (Entry & { block_time: number | null; change_sats: number })[];
  next: string | null;
};

function btc(sats: number) {
  const digits = Math.abs(sats).toString().padStart(9, "0");
  return (sats < 0 ? "−" : "") + digits.slice(0, -8) + "." + digits.slice(-8);
}

const time = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  dateStyle: "short",
  timeStyle: "medium",
});

const hash = /^[0-9a-f]{64}$/;
function validEntry(entry: Entry) {
  return (
    hash.test(entry.txid) && Number.isSafeInteger(entry.confirmations) && entry.confirmations >= 0
  );
}

async function load(token: string, wallet: Wallet, after?: string): Promise<Activity | null> {
  try {
    if (after !== undefined && !hash.test(after)) return null;
    const path = "/wallets/" + encodeURIComponent(wallet.id) + "/activity";
    const response = await backendClient.fetch(path + (after ? "?after=" + after : ""), {
      method: "GET",
      headers: { Authorization: "Bearer " + token },
    });
    if (response.status === 401) redirect("/login");
    if (!response.ok) return null;
    const data: Activity = await response.json();
    if (
      data.network !== config.bitcoinNetwork ||
      data.address !== wallet.address ||
      !Number.isFinite(Date.parse(data.checked_at)) ||
      ![data.confirmed_sats, data.pending_sats, data.total_sats].every(Number.isSafeInteger) ||
      data.confirmed_sats < 0 ||
      data.confirmed_sats + data.pending_sats !== data.total_sats ||
      !Array.isArray(data.utxos) ||
      !Array.isArray(data.transactions) ||
      !data.utxos.every(
        (u) =>
          validEntry(u) &&
          Number.isSafeInteger(u.vout) &&
          u.vout >= 0 &&
          Number.isSafeInteger(u.value_sats) &&
          u.value_sats >= 0,
      ) ||
      data.utxos.reduce((sum, u) => sum + u.value_sats, 0) !== data.total_sats ||
      !data.transactions.every(
        (tx) =>
          validEntry(tx) &&
          Number.isSafeInteger(tx.change_sats) &&
          (tx.block_time === null ||
            (Number.isSafeInteger(tx.block_time) &&
              Number.isFinite(new Date(tx.block_time * 1000).getTime()))),
      ) ||
      (data.next !== null && !hash.test(data.next))
    )
      return null;
    return data;
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

export default async function WalletActivity({
  token,
  wallet,
  history = false,
  after,
}: {
  token: string;
  wallet: Wallet;
  history?: boolean;
  after?: string;
}) {
  const data = await load(token, wallet, after);
  return (
    <section className="mt-6 grid min-w-0 gap-4" aria-live="polite">
      {!after && <RefreshActivity />}
      {after && (
        <Link href="/transactions" className="underline">
          最新の履歴に戻る
        </Link>
      )}
      {!data ? (
        <ErrorState
          title="入出金情報を取得できません"
          message="Bitcoin の照会先設定と接続状況を確認し、再読み込みしてください。"
        />
      ) : history ? (
        <>
          <ListPanel
            title="入出金履歴"
            rows={data.transactions.map((tx) => ({
              id: tx.txid,
              timestamp: tx.block_time === null ? "—" : time.format(tx.block_time * 1000),
              type: tx.change_sats > 0 ? "入金" : tx.change_sats < 0 ? "出金" : "増減なし",
              amount: btc(tx.change_sats),
              confirmations: tx.confirmations,
              status: tx.confirmations ? "承認済み" : "未承認",
            }))}
            emptyState={<EmptyState title="取引はありません" />}
            columns={[
              { key: "timestamp", label: "ブロック日時（日本時間）" },
              { key: "type", label: "種別" },
              { key: "amount", label: "増減（BTC）", align: "right" },
              { key: "confirmations", label: "承認数", align: "right" },
              { key: "status", label: "状態" },
              { key: "id", label: "トランザクションID", mono: true },
            ]}
          />
          {data.next && (
            <Link className="underline" href={"/transactions?after=" + data.next}>
              以前の取引を見る
            </Link>
          )}
        </>
      ) : (
        <>
          <DetailPanel
            title="受取アドレスの残高"
            rows={[
              ["承認済み", btc(data.confirmed_sats) + " BTC"],
              ["未承認の増減", btc(data.pending_sats) + " BTC"],
              ["合計", btc(data.total_sats) + " BTC"],
              [
                "取引",
                <Link key="history" className="underline" href="/transactions">
                  入出金履歴を見る
                </Link>,
              ],
            ]}
          />
          <ListPanel
            title="未使用の出力（UTXO）"
            rows={data.utxos.map((u) => ({
              id: u.txid + ":" + u.vout,
              amount: btc(u.value_sats),
              confirmations: u.confirmations,
            }))}
            columns={[
              { key: "amount", label: "金額（BTC）", align: "right" },
              { key: "confirmations", label: "承認数", align: "right" },
              { key: "id", label: "トランザクションID : 出力番号", mono: true },
            ]}
            emptyState={<EmptyState title="未使用の出力はありません" />}
          />
        </>
      )}
      {data && (
        <p className="text-sm text-muted">
          最終照会 {time.format(Date.parse(data.checked_at))}（日本時間）
          {!after && " · 60秒ごとに自動更新"}
        </p>
      )}
    </section>
  );
}
