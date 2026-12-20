import Navigation from "@/components/common/layout/navigation";
import Header from "@/components/common/layout/header";
import SessionExpiry from "@/components/common/layout/session-expiry";
import { requireAccessToken } from "@/cookies";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const token = await requireAccessToken();
  // Only schedule the UI redirect here. The API verifies the JWT on every request.
  let expiresAt: number;
  try {
    expiresAt = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).exp;
  } catch {
    expiresAt = 0;
  }
  return (
    <>
      {Number.isSafeInteger(expiresAt) && expiresAt > 0 && (
        <SessionExpiry expiresAt={expiresAt} />
      )}
      <Header showLogout />
      <div className="min-h-[calc(100svh-56px)] md:grid md:grid-cols-[224px_minmax(0,1fr)]">
        <Navigation />
        <main className="mx-auto w-full max-w-[1280px] bg-surface p-4 sm:p-8">{children}</main>
      </div>
    </>
  );
}
