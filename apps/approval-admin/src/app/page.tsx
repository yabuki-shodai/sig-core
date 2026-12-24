import { Suspense } from "react";
import { cookies } from "next/headers";
import { getSession } from "@/clients/approval";
import { sessionCookie } from "@/clients/cognito";
import { SessionExpiry } from "@/components/common/session-expiry";
import { login, logout } from "./(auth)/actions";

type Props = { searchParams: Promise<{ error?: string }> };

function Login({ message }: { message?: string }) {
  return (
    <section className="mx-auto mt-16 max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
      <h1 className="text-xl font-semibold">承認者ログイン</h1>
      <p className="my-4 text-sm text-slate-600">
        承認者アカウントで送金依頼を確認します。
      </p>
      {message && (
        <p role="alert" className="mb-4 text-sm text-red-800">
          {message}
        </p>
      )}
      <form action={login}>
        <button className="w-full rounded-lg bg-blue-800 px-4 py-3 font-medium text-white hover:bg-blue-900">
          Cognitoでログイン
        </button>
      </form>
    </section>
  );
}

async function Dashboard({ searchParams }: Props) {
  const token = (await cookies()).get(sessionCookie)?.value;
  const { error } = await searchParams;
  const unavailable =
    "認証状態を確認できません。時間をおいて再度お試しください。";
  if (error === "unavailable") return <Login message={unavailable} />;
  if (error === "login")
    return <Login message="ログインできません。承認権限を確認してください。" />;
  if (!token) return <Login />;
  const session = await getSession(token).catch(() => undefined);
  if (session === undefined) return <Login message={unavailable} />;
  if (!session)
    return <Login message="セッションが無効です。再度ログインしてください。" />;
  const { username, expiresAt } = session;
  return (
    <section>
      <SessionExpiry expiresAt={expiresAt} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">送金承認</h1>
        <form action={logout} className="flex items-center gap-4 text-sm">
          <span>{username}</span>
          <button className="rounded-lg border border-slate-300 bg-white px-4 py-2">
            ログアウト
          </button>
        </form>
      </div>
    </section>
  );
}

export default function Home(props: Props) {
  return (
    <main className="mx-auto max-w-5xl p-6">
      <header className="mb-8 text-lg font-bold tracking-tight text-blue-900">
        SigCore
      </header>
      <Suspense fallback={<p>認証状態を確認しています…</p>}>
        <Dashboard {...props} />
      </Suspense>
    </main>
  );
}
