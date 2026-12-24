import Link from "next/link";
import TransactionList from "@/components/transactions/transaction-list";
import { Suspense } from "react";
import { walletClient } from "@/clients/wallet-client";
import { EmptyState, ErrorState } from "@/components/common";
import AuthenticatedPage from "@/components/common/layout/authenticated-page";
import WalletDataSection from "@/components/wallets/wallet-data-section";
import type { Wallet } from "@/dto/wallet-response";
import { requireAccessToken } from "@/cookies";
import { handleWalletError, WalletError } from "@/errors/wallet-error";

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
      ) : !wallet ? (
        <EmptyState title="ウォレット未登録" />
      ) : (
        <Suspense fallback={<p>取引を照会中…</p>}>
          <TransactionSection
            token={token}
            wallet={wallet}
            after={Array.isArray(after) ? "" : after}
          />
        </Suspense>
      )}
    </AuthenticatedPage>
  );
}

async function TransactionSection({
  token,
  wallet,
  after,
}: {
  token: string;
  wallet: Wallet;
  after?: string;
}) {
  const result = await walletClient.getTransactions(token, wallet, after);
  if (result.error && result.error !== WalletError.ExplorerUnavailable) {
    return (
      <>
        <ErrorState title="履歴を確認できません" message={result.error} />
        {result.error === WalletError.InvalidCursor && (
          <Link href="/transactions" className="underline">
            最新の履歴に戻る
          </Link>
        )}
      </>
    );
  }
  const data = result.data;
  return (
    <WalletDataSection checkedAt={data?.checked_at} autoRefresh={!after}>
      {after && (
        <Link href="/transactions" className="underline">
          最新の履歴に戻る
        </Link>
      )}
      {data && <TransactionList transactions={data.transactions} next={data.next} />}
    </WalletDataSection>
  );
}
