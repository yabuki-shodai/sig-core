import { config } from "@/configs/config";
import { ApiError } from "@/errors/api-error";

export class BackendClient {
  async fetch(path: string, init: RequestInit): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("X-API-Key", config.apiKey);
    const url = new URL(path, config.serverUrl);

    const response = await fetch(url, {
      method: init.method,
      headers,
      body: init.body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw await ApiError.from(response);
    return response;
  }
}

export const backendClient = new BackendClient();
