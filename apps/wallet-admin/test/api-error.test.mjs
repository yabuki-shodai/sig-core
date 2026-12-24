import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../src/errors/api-error.ts";

test("only session failures require login", async () => {
  const key = await ApiError.from(Response.json({ code: "API_KEY_INVALID" }, { status: 401 }));
  assert.equal(key.requiresLogin, false);
  const session = await ApiError.from(new Response(null, { status: 401 }));
  assert.equal(session.requiresLogin, true);
});

test("preserves HTTP status without trusting invalid codes or upstream messages", async () => {
  for (const body of ["", "<html>", "null", '{"code":"UNKNOWN"}', '{"code":"API_KEY_INVALID"}']) {
    const error = await ApiError.from(new Response(body, { status: 409 }));
    assert.equal(error.status, 409);
    assert.equal(error.code, undefined);
    assert.equal(error.requiresLogin, false);
  }
  const response = Response.json(
    { statusCode: 401, code: "EXPLORER_UNAVAILABLE", message: "private" },
    { status: 503 },
  );
  const error = await ApiError.from(response);
  assert.equal(error.code, "EXPLORER_UNAVAILABLE");
  assert.equal(error.status, 503);
  assert.doesNotMatch(error.message + JSON.stringify(error), /private/);
});
