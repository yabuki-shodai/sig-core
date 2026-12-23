import { EmptyState, ListPanel } from "@/components/common";
import type { Utxo } from "@/dto/wallet-balance-response";
import { formatBtc } from "@/utils/bitcoin";

export default function UtxoList({ utxos }: { utxos: Utxo[] }) {
  return (
    <ListPanel
      title="未使用の出力（UTXO）"
      rows={utxos.map((u) => ({
        id: u.txid + ":" + u.vout,
        source: u.chain === 1 ? `お釣り (1/${u.address_index})` : "受取 (0/0)",
        amount: formatBtc(u.value_sats),
        confirmations: u.confirmations,
      }))}
      columns={[
        { key: "source", label: "アドレス種別" },
        { key: "amount", label: "金額（BTC）", align: "right" },
        { key: "confirmations", label: "承認数", align: "right" },
        { key: "id", label: "トランザクションID : 出力番号", mono: true },
      ]}
      emptyState={<EmptyState title="未使用の出力はありません" />}
    />
  );
}
