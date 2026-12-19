import type { NextRequest } from "next/server";
import { authorized } from "@/services/authorization";

export function proxy(request: NextRequest) {
  if (!process.env.WALLET_UI_PASSWORD)
    return new Response("Set WALLET_UI_PASSWORD in .env.local", { status: 503 });
  if (!authorized(request.headers))
    return new Response("Authentication required", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="SigCore"' },
    });
}

export const config = { matcher: "/" };
