import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Challenge } from "@/dto/auth-response";
import { challengeCookie, options } from "@/cookies";

function challengePath(step: Challenge["step"]) {
  return step === "NEW_PASSWORD_REQUIRED" ? "/new-password" : "/mfa";
}

export async function continueChallenge(challenge: Challenge): Promise<never> {
  const jar = await cookies();
  const value = Buffer.from(JSON.stringify(challenge)).toString("base64url");
  jar.set(challengeCookie, value, { ...options, maxAge: 15 * 60 });
  redirect(challengePath(challenge.step));
}

export async function requireChallenge(path: "/mfa" | "/new-password"): Promise<Challenge> {
  const value = (await cookies()).get(challengeCookie)?.value;
  if (!value) redirect("/login");

  let challenge: Challenge;
  try {
    challenge = JSON.parse(Buffer.from(value, "base64url").toString());
  } catch {
    console.error("[wallet-admin] Invalid challenge cookie format");
    redirect("/login");
  }
  if (!challenge?.session || !challenge.user || !challenge.step) {
    console.error("[wallet-admin] Missing challenge fields");
    redirect("/login");
  }
  const next = challengePath(challenge.step);
  if (path !== next) redirect(next);
  return challenge;
}
