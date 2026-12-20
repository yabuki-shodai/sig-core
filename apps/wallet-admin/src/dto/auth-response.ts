export type Challenge = {
  step: "NEW_PASSWORD_REQUIRED" | "MFA_SETUP" | "SOFTWARE_TOKEN_MFA";
  session: string;
  user: string;
  secret?: string;
};

export type AuthResponse = { accessToken: string; expiresAt: number } | Challenge;

export type CurrentUserResponse = {
  sub: string;
  username: string;
  groups: string[];
  admin: boolean;
  exp: number;
};
