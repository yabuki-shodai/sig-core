import { Suspense } from "react";
import WalletActivity from "@/components/wallets/activity";
import { authClient } from "@/clients/auth-client";
import { walletClient } from "@/clients/wallet-client";
import WalletDetails from "@/components/wallets/wallet-details";
import { config } from "@/configs/config";
import { requireAccessToken } from "@/cookies";
import { handleCurrentUserError } from "@/errors/auth-error";
import { failure, handleWalletError, WalletError } from "@/errors/wallet-error";

export const metadata = { title: "ウォレット | SigCore" };

export default async function WalletsPage() {
  const token = await requireAccessToken();
  let initial = await walletClient.get(token).catch((error) => handleWalletError(error, "GET"));
  const network = config.bitcoinNetwork;

  if (!initial.wallet && !initial.error) {
    const user = await authClient.getCurrentUser(token).catch(handleCurrentUserError);
    if (!user) initial = failure(WalletError.PermissionCheckFailed);
    else if (network === "mainnet") initial = failure(WalletError.MainnetRegistrationUnsupported);
    else initial = { wallet: null, canRegister: user.admin === true };
  }

  return (
    <>
      <WalletDetails key={initial.wallet?.id} initial={initial} network={network} />
      {initial.wallet && network === "testnet" && (
        <Suspense fallback={<p>残高を照会中…</p>}>
          <WalletActivity token={token} wallet={initial.wallet} />
        </Suspense>
      )}
    </>
  );
}
