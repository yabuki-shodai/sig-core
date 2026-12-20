"use client";

import { useActionState } from "react";
import Receive from "./receive";
import { Plus, QrCode, Settings2, TriangleAlert, Wallet } from "lucide-react";
import { registerWallet } from "@/app/(dashboard)/wallets/actions";
import {
  DetailPanel,
  EmptyState,
  ErrorState,
  PageHeader,
  RegistrationBadge,
  ReloadButton,
  SectionPanel,
} from "@/components/common";
import type { Result } from "@/dto/wallet-response";

export default function WalletDetails({
  initial,
  network,
}: {
  initial: Result;
  network: "testnet" | "mainnet";
}) {
  const [{ wallet, error }, register, pending] = useActionState(
    async () => registerWallet(),
    initial,
  );

  return (
    <>
      <PageHeader title="ウォレット">
        <ReloadButton />
        {!wallet && !error && initial.canRegister && (
          <form action={register}>
            <button className="primary" disabled={pending}>
              <Plus size={16} />
              {pending ? "登録中…" : "ウォレットを登録"}
            </button>
          </form>
        )}
      </PageHeader>
      {error ? (
        <ErrorState title="ウォレットを確認できません" message={error} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(328px,2fr)_minmax(0,3fr)]">
          <DetailPanel
            title={
              <>
                <Settings2 />
                ウォレット構成
              </>
            }
            rows={[
              ["登録状態", <RegistrationBadge key="registration" registered={!!wallet} />],
              ["ネットワーク", network === "mainnet" ? "Bitcoin Mainnet" : "Bitcoin Testnet"],
              ["アドレス形式", "P2WSH"],
              ["署名方式", "2-of-2 Multisig"],
              [
                "ウォレットID",
                wallet && (
                  <code key="id" className="font-mono break-all">
                    {wallet.id}
                  </code>
                ),
              ],
            ]}
          />
          <SectionPanel
            title={
              <>
                <QrCode />
                受取アドレス
              </>
            }
          >
            {wallet ? (
              <Receive address={wallet.address} />
            ) : (
              <EmptyState
                icon={Wallet}
                title="ウォレット未登録"
                description="登録後に受取アドレスが表示されます。"
              />
            )}
            <p className="flex items-start gap-2 border-t border-line pt-4 text-muted">
              <TriangleAlert size={16} className="mt-1 shrink-0 text-warning" />
              {network === "mainnet"
                ? "Bitcoin Mainnet 専用です。"
                : "Bitcoin Testnet 専用です。メインネットの BTC は送らないでください。"}
            </p>
          </SectionPanel>
        </div>
      )}
    </>
  );
}
