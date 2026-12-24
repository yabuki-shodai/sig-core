import { NextRequest, NextResponse } from "next/server";
import {
  authConfig,
  exchangeCode,
  loginCookie,
  sessionCookie,
} from "@/clients/cognito";
import { getSession } from "@/clients/approval";

export async function GET(request: NextRequest) {
  const login = request.cookies.get(loginCookie)?.value ?? "";
  const { home, cookie } = authConfig();
  const response = NextResponse.redirect(home + "/", 303);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.cookies.delete(loginCookie);
  try {
    const session = await exchangeCode(request.nextUrl.searchParams, login);
    if (session && (await getSession(session.token))) {
      response.cookies.set(sessionCookie, session.token, {
        ...cookie,
        maxAge: session.lifetime,
      });
      return response;
    }
    response.headers.set("Location", home + "/?error=login");
  } catch {
    response.headers.set("Location", home + "/?error=unavailable");
  }
  return response;
}
