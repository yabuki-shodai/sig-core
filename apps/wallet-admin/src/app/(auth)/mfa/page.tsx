import { AuthForm } from "@/components/common";
import { MfaField } from "@/components/mfa/mfa-field";
import { verifyMfa } from "../actions";
import { requireChallenge } from "../challenge";

export const metadata = { title: "多要素認証 | SigCore" };

export default async function MfaPage() {
  const { user, secret } = await requireChallenge("/mfa");
  const uri = secret
    ? `otpauth://totp/SigCore:${encodeURIComponent(user)}?secret=${encodeURIComponent(secret)}&issuer=SigCore`
    : undefined;
  return (
    <AuthForm
      action={verifyMfa}
      title={secret ? "認証アプリの登録" : "多要素認証"}
      submit="認証する"
      back
    >
      <MfaField uri={uri} />
    </AuthForm>
  );
}
