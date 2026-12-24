import { authClient } from "@/clients/auth-client";
import { requireAccessToken } from "@/cookies";
import { handleCurrentUserError } from "@/errors/auth-error";
import { ErrorState } from "../state/error-state";
import { PageHeader } from "./page-header";

export default async function AuthenticatedPage({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const token = await requireAccessToken();
  const user = await authClient.getCurrentUser(token).catch(handleCurrentUserError);

  return (
    <>
      <PageHeader title={title} />
      {typeof user === "string" ? (
        <ErrorState title="アクセス権限を確認できません" message={user} />
      ) : (
        children
      )}
    </>
  );
}
