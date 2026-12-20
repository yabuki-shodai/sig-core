import { AuthForm, PasswordField } from "@/components/common";
import { changePassword } from "../actions";
import { requireChallenge } from "../challenge";

export const metadata = { title: "パスワード変更 | SigCore" };

export default async function NewPasswordPage() {
  await requireChallenge("/new-password");
  return (
    <AuthForm action={changePassword} title="パスワード変更" submit="パスワードを変更" back>
      <PasswordField newPassword />
    </AuthForm>
  );
}
