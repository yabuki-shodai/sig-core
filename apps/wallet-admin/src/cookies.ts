import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const accessCookie = "sigcore-access";
export const challengeCookie = "sigcore-challenge";
export const options = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/",
} as const;

export async function requireAccessToken() {
  const token = (await cookies()).get(accessCookie)?.value;
  if (!token) redirect("/login");
  return token;
}
