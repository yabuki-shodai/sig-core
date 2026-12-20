import { walletClient } from "@/clients/wallet-client";
import { ErrorState, PageHeader, ReloadButton } from "@/components/common";
import SignerTable from "@/components/signers/signer-table";
import { requireAccessToken } from "@/cookies";
import { handleWalletError } from "@/errors/wallet-error";

export const metadata = { title: "署名者 | SigCore" };

export default async function SignersPage() {
  const token = await requireAccessToken();
  const { wallet, error } = await walletClient
    .get(token)
    .catch((error) => handleWalletError(error, "GET"));
  return (
    <>
      <PageHeader title="署名者">
        <ReloadButton />
      </PageHeader>
      {error ? (
        <ErrorState title="署名者を確認できません" message={error} />
      ) : (
        <SignerTable registered={!!wallet} />
      )}
    </>
  );
}
