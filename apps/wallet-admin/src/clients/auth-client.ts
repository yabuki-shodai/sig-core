import type { LoginRequest, MfaRequest, NewPasswordRequest } from "@/dto/auth-request";
import type { AuthResponse, CurrentUserResponse } from "@/dto/auth-response";
import { backendClient } from "./backend-client";

export class AuthClient {
  async login(body: LoginRequest): Promise<AuthResponse> {
    const response = await backendClient.fetch("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return response.json();
  }

  async changePassword(body: NewPasswordRequest): Promise<AuthResponse> {
    const response = await backendClient.fetch("/auth/new-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return response.json();
  }

  async verifyMfa(body: MfaRequest): Promise<AuthResponse> {
    const response = await backendClient.fetch("/auth/mfa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return response.json();
  }

  async logout(accessToken: string): Promise<void> {
    await backendClient.fetch("/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  }

  async getCurrentUser(token: string): Promise<CurrentUserResponse> {
    const response = await backendClient.fetch("/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.json();
  }
}

export const authClient = new AuthClient();
