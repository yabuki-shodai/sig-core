import { timingSafeEqual } from "node:crypto";

export function authorized(headers: Headers) {
  const password = process.env.WALLET_UI_PASSWORD;
  if (!password) return false;
  const expected = Buffer.from("Basic " + Buffer.from("admin:" + password).toString("base64"));
  const actual = Buffer.from(headers.get("authorization") ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
