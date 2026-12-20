"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { AuthFormState } from "@/app/(auth)/actions";

type Props = {
  action: (state: AuthFormState, form: FormData) => Promise<AuthFormState>;
  title: string;
  submit: string;
  back?: boolean;
  children: React.ReactNode;
};

export function AuthForm({ action, title, submit, back, children }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction}>
      <h1 className="mb-6">{title}</h1>
      {children}
      {state.error && (
        <p className="mt-3 text-danger" role="alert">
          {state.error}
        </p>
      )}
      <button className="primary mt-6 h-10 w-full" type="submit" disabled={pending}>
        {pending ? "確認中…" : submit}
      </button>
      {back && (
        <Link href="/login" className="mt-4 block text-center text-primary underline">
          ログインに戻る
        </Link>
      )}
    </form>
  );
}
