import type { LoginRequest, MfaRequest, NewPasswordRequest } from "@/dto/auth-request";
import type { AuthResponse, CurrentUserResponse } from "@/dto/auth-response";
import { backendClient } from "./backend-client";
import { AuthHttpError } from "@/errors/auth-error";

export class AuthClient {
  async login(body: LoginRequest): Promise<AuthResponse> {
    const response = await backendClient.fetch("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new AuthHttpError(response.status);
    return response.json();
  }

  async changePassword(body: NewPasswordRequest): Promise<AuthResponse> {
    const response = await backendClient.fetch("/auth/new-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new AuthHttpError(response.status);
    return response.json();
  }

  async verifyMfa(body: MfaRequest): Promise<AuthResponse> {
    const response = await backendClient.fetch("/auth/mfa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new AuthHttpError(response.status);
    return response.json();
  }

  async logout(accessToken: string): Promise<void> {
    const response = await backendClient.fetch("/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) throw new AuthHttpError(response.status);
  }

  async getCurrentUser(token: string): Promise<CurrentUserResponse> {
    const response = await backendClient.fetch("/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new AuthHttpError(response.status);
    return response.json();
  }
}

export const authClient = new AuthClient();
