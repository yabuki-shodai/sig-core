import WalletBalance from "@/components/wallets/wallet-balance";
import { ErrorState } from "@/components/common";
import UtxoList from "@/components/wallets/utxo-list";
import { Suspense } from "react";
import WalletDataSection from "@/components/wallets/wallet-data-section";
import type { Wallet } from "@/dto/wallet-response";
import { authClient } from "@/clients/auth-client";
import { walletClient } from "@/clients/wallet-client";
import WalletDetails from "@/components/wallets/wallet-details";
import { config } from "@/configs/config";
import { requireAccessToken } from "@/cookies";
import { handleCurrentUserError } from "@/errors/auth-error";
import { handleWalletError, WalletError } from "@/errors/wallet-error";

export const metadata = { title: "ウォレット | SigCore" };

export default async function WalletsPage() {
  const token = await requireAccessToken();
  let initial = await walletClient.get(token).catch((error) => handleWalletError(error, "GET"));
  const network = config.bitcoinNetwork;

  if (!initial.wallet && !initial.error) {
    const user = await authClient.getCurrentUser(token).catch(handleCurrentUserError);
    if (typeof user === "string") return <ErrorState title="権限を確認できません" message={user} />;
    initial = { wallet: null, canRegister: user.admin === true };
  }

  if (!initial.wallet) return <WalletDetails initial={initial} network={network} />;
  const wallet = initial.wallet;
  return (
    <Suspense
      key={wallet.id}
      fallback={
        <>
          <WalletDetails initial={{ wallet }} network={network} />
          <p>残高を照会中…</p>
        </>
      }
    >
      <BalanceSection token={token} wallet={wallet} />
    </Suspense>
  );
}

async function BalanceSection({ token, wallet }: { token: string; wallet: Wallet }) {
  const { data, error } = await walletClient.getBalance(token, wallet);
  // 照合失敗時は読み込み中に表示した受取先も含めて置き換える。
  if (error && error !== WalletError.ExplorerUnavailable)
    return <ErrorState title="ウォレットを確認できません" message={error} />;
  return (
    <>
      <WalletDetails initial={{ wallet }} network={config.bitcoinNetwork} />
      <WalletDataSection checkedAt={data?.checked_at}>
        {data && (
          <>
            <WalletBalance balance={data} />
            <UtxoList utxos={data.utxos} />
          </>
        )}
      </WalletDataSection>
    </>
  );
}
