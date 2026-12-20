import { cookies } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { authClient } from "@/clients/auth-client";
import { logApiError } from "@/errors/log-api-error";
import { AuthForm, PasswordField } from "@/components/common";
import { UsernameField } from "@/components/login/username-field";
import { signIn } from "../actions";
import { accessCookie } from "@/cookies";

export const metadata = { title: "ログイン | SigCore" };

export default async function LoginPage() {
  const token = (await cookies()).get(accessCookie)?.value;
  if (token) {
    const user = await authClient.getCurrentUser(token).catch((error) => {
      unstable_rethrow(error);
      logApiError("GET /auth/me", error);
      return null;
    });
    if (user) redirect("/wallets");
  }

  return (
    <AuthForm action={signIn} title="ログイン" submit="ログイン">
      <UsernameField />
      <PasswordField />
    </AuthForm>
  );
}
