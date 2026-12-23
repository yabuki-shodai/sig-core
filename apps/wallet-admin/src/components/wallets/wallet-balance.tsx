import Link from "next/link";
import { DetailPanel } from "@/components/common";
import type { WalletBalanceResponse } from "@/dto/wallet-balance-response";
import { formatBtc } from "@/utils/bitcoin";

export default function WalletBalance({ balance }: { balance: WalletBalanceResponse }) {
  return (
    <DetailPanel
      title="受取アドレスの残高"
      rows={[
        ["承認済み", formatBtc(balance.confirmed_sats) + " BTC"],
        ["未承認の増減", formatBtc(balance.pending_sats) + " BTC"],
        ["合計", formatBtc(balance.total_sats) + " BTC"],
        [
          "取引",
          <Link key="history" className="underline" href="/transactions">
            入出金履歴を見る
          </Link>,
        ],
      ]}
    />
  );
}
