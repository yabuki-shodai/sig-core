"use server";

import { AuthError } from "@/errors/auth-error";
import { ApiError } from "@/errors/api-error";
import { logApiError } from "@/errors/log-api-error";
import { cookies, headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { authClient } from "@/clients/auth-client";
import type { AuthResponse } from "@/dto/auth-response";
import { continueChallenge, requireChallenge } from "./challenge";
import { accessCookie, challengeCookie, options } from "@/cookies";

export type AuthFormState = { error?: AuthError };

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

export async function signIn(_: AuthFormState, form: FormData) {
  if (!(await headers()).get("origin")) {
    console.error("[wallet-admin] signIn failed: missing Origin");
    return { error: AuthError.InvalidOrigin };
  }
  const jar = await cookies();
  jar.delete(challengeCookie);
  jar.delete("sigcore-refresh");

  let data: AuthResponse;
  try {
    data = await authClient.login({
      user: field(form, "user").trim(),
      password: field(form, "password"),
    });
  } catch (error) {
    return handleAuthError(error, "login");
  }
  return completeAuthentication(data);
}

export async function changePassword(_: AuthFormState, form: FormData) {
  const { user, session } = await requireChallenge("/new-password");
  if (!(await headers()).get("origin")) {
    console.error("[wallet-admin] changePassword failed: missing Origin");
    return { error: AuthError.InvalidOrigin };
  }

  let data: AuthResponse;
  try {
    data = await authClient.changePassword({
      user,
      session,
      password: field(form, "password"),
    });
  } catch (error) {
    return handleAuthError(error, "new-password");
  }
  return completeAuthentication(data);
}

export async function verifyMfa(_: AuthFormState, form: FormData) {
  const { user, session, step } = await requireChallenge("/mfa");
  if (!(await headers()).get("origin")) {
    console.error("[wallet-admin] verifyMfa failed: missing Origin");
    return { error: AuthError.InvalidOrigin };
  }
  if (step !== "MFA_SETUP" && step !== "SOFTWARE_TOKEN_MFA") redirect("/login");

  let data: AuthResponse;
  try {
    data = await authClient.verifyMfa({ user, session, step, code: field(form, "code") });
  } catch (error) {
    return handleAuthError(error, "mfa");
  }
  return completeAuthentication(data);
}

async function handleAuthError(
  error: unknown,
  path: "login" | "new-password" | "mfa",
): Promise<AuthFormState> {
  unstable_rethrow(error);
  logApiError(`POST /auth/${path}`, error);
  if (!(error instanceof ApiError)) return { error: AuthError.ConnectionFailed };
  if (error.code === "API_KEY_INVALID") return { error: AuthError.Configuration };
  if (error.code === "AUTH_UNAVAILABLE") return { error: AuthError.ServiceUnavailable };
  switch (error.status) {
    case 400:
      return {
        error: path === "new-password" ? AuthError.InvalidPassword : AuthError.InvalidInput,
      };
    case 401:
      if (path === "login") return { error: AuthError.SignInFailed };
      (await cookies()).delete(challengeCookie);
      redirect("/login");
    case 403:
      return { error: AuthError.Forbidden };
    case 429:
      return { error: AuthError.TooManyRequests };
    default:
      return { error: AuthError.Unexpected };
  }
}

async function completeAuthentication(data: AuthResponse): Promise<never> {
  if ("step" in data) return continueChallenge(data);

  const jar = await cookies();
  jar.delete(challengeCookie);
  if (
    !data.accessToken ||
    !Number.isSafeInteger(data.expiresAt) ||
    data.expiresAt * 1000 <= Date.now()
  ) {
    jar.delete(accessCookie);
    redirect("/login");
  }
  jar.set(accessCookie, data.accessToken, {
    ...options,
    expires: new Date(data.expiresAt * 1000),
  });
  redirect("/wallets");
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(accessCookie)?.value;
  jar.delete(accessCookie);
  jar.delete(challengeCookie);
  jar.delete("sigcore-refresh");
  if (token) {
    await authClient.logout(token).catch((error) => logApiError("POST /auth/logout", error));
  }
  redirect("/login");
}
