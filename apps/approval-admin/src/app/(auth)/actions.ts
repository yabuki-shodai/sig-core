"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  authConfig,
  loginCookie,
  sessionCookie,
  startLogin,
} from "@/clients/cognito";

export async function login() {
  const { url, login } = startLogin();
  (await cookies()).set(loginCookie, login, {
    ...authConfig().cookie,
    maxAge: 600,
  });
  redirect(url);
}

export async function logout() {
  const store = await cookies();
  store.delete(sessionCookie);
  store.delete(loginCookie);
  const { domain, home, clientId } = authConfig();
  const params = new URLSearchParams({
    client_id: clientId,
    logout_uri: home + "/",
  });
  redirect(domain + "/logout?" + params);
}
