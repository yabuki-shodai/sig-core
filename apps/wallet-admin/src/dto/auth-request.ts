export type LoginRequest = {
  user: string;
  password: string;
};

export type NewPasswordRequest = {
  user: string;
  session: string;
  password: string;
};

export type MfaRequest = {
  user: string;
  session: string;
  step: "MFA_SETUP" | "SOFTWARE_TOKEN_MFA";
  code: string;
};
