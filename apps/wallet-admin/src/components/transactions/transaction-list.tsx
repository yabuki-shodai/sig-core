import Link from "next/link";
import { EmptyState, ListPanel } from "@/components/common";
import type { Transaction } from "@/dto/wallet-balance-response";
import { formatBtc } from "@/utils/bitcoin";
import { japanTime } from "@/utils/date-time";

export default function TransactionList({
  requests,
  transactions,
  next,
}: {
  requests: Map<string, string>;
  transactions: Transaction[];
  next: string | null;
}) {
  return (
    <>
      <ListPanel
        title="入出金履歴"
        rows={transactions.map((tx) => ({
          id: tx.txid,
          request: requests.get(tx.txid) ?? "—",
          href: requests.has(tx.txid) ? "/transfer-requests/" + requests.get(tx.txid) : "",
          timestamp: tx.block_time === null ? "—" : japanTime.format(tx.block_time * 1000),
          type: tx.change_sats > 0 ? "入金" : tx.change_sats < 0 ? "出金" : "増減なし",
          amount: formatBtc(tx.change_sats),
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
          { key: "request", label: "送金申請ID", hrefKey: "href" },
          { key: "id", label: "トランザクションID", mono: true },
        ]}
      />
      {next && (
        <Link className="underline" href={"/transactions?after=" + next}>
          以前の取引を見る
        </Link>
      )}
    </>
  );
}
