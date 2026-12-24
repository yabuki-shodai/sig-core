import { createHash, randomBytes } from "node:crypto";
import { origin } from "./approval";

export const sessionCookie = "approval_session";
export const loginCookie = "approval_login";

export function authConfig() {
  const clientId = process.env.COGNITO_CLIENT_ID;
  if (!clientId) throw new Error("CognitoクライアントIDが未設定です");
  const domain = origin(process.env.COGNITO_ORIGIN);
  const home = origin(process.env.APPROVAL_ADMIN_ORIGIN, true);
  const cookie = {
    path: "/",
    httpOnly: true,
    secure: home.startsWith("https:"),
    sameSite: "lax" as const,
  };
  return { clientId, domain, home, cookie };
}

export function startLogin() {
  const { domain, home, clientId } = authConfig();
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: home + "/callback",
    response_type: "code",
    scope: "openid",
    state,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  });
  return {
    url: domain + "/oauth2/authorize?" + params,
    login: state + "." + verifier,
  };
}

export async function exchangeCode(query: URLSearchParams, login: string) {
  const [state, verifier] = login.split(".");
  const code = query.get("code");
  if (!code || !state || !verifier || query.get("state") !== state) return null;
  const { domain, home, clientId } = authConfig();
  const response = await fetch(domain + "/oauth2/token", {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      redirect_uri: home + "/callback",
      code_verifier: verifier,
      code,
    }),
  });
  if (!response.ok) return null;
  const { access_token: token, expires_in: lifetime } = await response.json();
  if (
    typeof token !== "string" ||
    !token ||
    !Number.isSafeInteger(lifetime) ||
    lifetime <= 0
  )
    return null;
  return { token, lifetime };
}
