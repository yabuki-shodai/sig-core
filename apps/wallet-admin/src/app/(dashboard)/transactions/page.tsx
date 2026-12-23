import { Suspense } from "react";
import { walletClient } from "@/clients/wallet-client";
import { EmptyState, ErrorState } from "@/components/common";
import AuthenticatedPage from "@/components/common/layout/authenticated-page";
import WalletActivity from "@/components/wallets/activity";
import { config } from "@/configs/config";
import { requireAccessToken } from "@/cookies";
import { handleWalletError } from "@/errors/wallet-error";

export const metadata = { title: "トランザクション | SigCore" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ after?: string | string[] }>;
}) {
  const token = await requireAccessToken();
  const { wallet, error } = await walletClient.get(token).catch((e) => handleWalletError(e, "GET"));
  const { after } = await searchParams;
  return (
    <AuthenticatedPage title="トランザクション">
      {error ? (
        <ErrorState title="ウォレットを確認できません" message={error} />
      ) : config.bitcoinNetwork !== "testnet" ? (
        <EmptyState title="入出金履歴は Testnet 専用です" />
      ) : !wallet ? (
        <EmptyState title="ウォレット未登録" />
      ) : (
        <Suspense fallback={<p>取引を照会中…</p>}>
          <WalletActivity
            token={token}
            wallet={wallet}
            history
            after={Array.isArray(after) ? "" : after}
          />
        </Suspense>
      )}
    </AuthenticatedPage>
  );
}
