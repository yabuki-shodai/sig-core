import { createServer } from "node:http";
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { getSession, origin } from "../src/clients/approval.ts";

const token = (exp) =>
  "test." +
  Buffer.from(JSON.stringify({ exp })).toString("base64url") +
  ".test";
const valid = token(Math.floor(Date.now() / 1000) + 600);
const api = createServer((req, res) => {
  if (
    req.url !== "/session" ||
    req.headers.authorization !== "Bearer " + valid
  ) {
    res.writeHead(401).end();
    return;
  }
  res.end(JSON.stringify({ username: "reviewer" }));
});
let server;

async function listen(server) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return "http://127.0.0.1:" + server.address().port;
}

let home;
before(async () => {
  process.env.APPROVAL_API_ORIGIN = await listen(api);
  process.env.COGNITO_ORIGIN = "https://login.example.invalid";
  process.env.COGNITO_CLIENT_ID = "test";
  const portProbe = createServer();
  home = await listen(portProbe);
  await new Promise((resolve) => portProbe.close(resolve));
  process.env.APPROVAL_ADMIN_ORIGIN = home;
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "dev",
      "-H",
      "127.0.0.1",
      "-p",
      new URL(home).port,
    ],
    { stdio: "inherit" },
  );
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error("Next.js の起動失敗");
    const response = await fetch(home).catch(() => null);
    if (response?.ok) return;
    await wait(100);
  }
  throw new Error("Next.js の起動がタイムアウトしました");
});

after(async () => {
  api.close();
  if (server?.exitCode === null && !server.signalCode) {
    const exited = once(server, "exit");
    server.kill("SIGTERM");
    await exited;
  }
});

test("外部への平文通信、認証情報付きURL、パス付きURLを拒否する", () => {
  for (const url of [
    "http://example.invalid",
    "https://a@b.invalid",
    "https://b.invalid/path",
  ]) {
    assert.throws(() => origin(url, true));
  }
});

test("トークンの照合に失敗すると承認者の情報を返さない", async () => {
  assert.equal(await getSession(token(1)), null);
  assert.equal((await getSession(valid)).username, "reviewer");
});

test("承認者の画面は認証されたリクエストに限り表示する", async () => {
  for (const cookie of [valid, token(1), ""]) {
    const page = await fetch(home, {
      headers: { cookie: "approval_session=" + cookie },
    });
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.equal(html.includes("ログアウト"), cookie === valid);
    assert.equal(html.includes("承認者ログイン"), cookie !== valid);
    assert.equal(html.includes(valid), false);
  }
});

test("state不一致ではセッションを発行しない", async () => {
  const response = await fetch(home + "/callback?code=test&state=wrong", {
    headers: { cookie: "approval_login=expected.verifier" },
    redirect: "manual",
  });
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), home + "/?error=login");
  assert.doesNotMatch(response.headers.get("set-cookie"), /approval_session=/);
});

test("ログアウトでセッションCookieを削除してCognitoへ遷移する", async () => {
  const cookie = "approval_session=" + valid;
  const page = await fetch(home, { headers: { cookie } });
  const html = await page.text();
  const field = html.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
  assert.ok(field);
  const body = new FormData();
  body.set(field, "");
  const response = await fetch(home, {
    method: "POST",
    headers: { cookie, origin: home },
    body,
    redirect: "manual",
  });
  assert.equal(response.status, 303);
  assert.match(response.headers.get("set-cookie"), /approval_session=;/);
  assert.equal(new URL(response.headers.get("location")).pathname, "/logout");
  const nextPage = await fetch(home, {
    headers: { cookie: "approval_session=" },
  });
  const afterLogout = await nextPage.text();
  assert.match(afterLogout, /承認者ログイン/);
  assert.doesNotMatch(afterLogout, /ログアウト/);
});

test("ログインは固定のコールバックとPKCEを使う", async () => {
  const html = await (await fetch(home)).text();
  const field = html.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
  assert.ok(field);
  const body = new FormData();
  body.set(field, "");
  const response = await fetch(home, {
    method: "POST",
    headers: { origin: home },
    body,
    redirect: "manual",
  });
  assert.equal(response.status, 303);
  const url = new URL(response.headers.get("location"));
  assert.equal(url.origin, process.env.COGNITO_ORIGIN);
  assert.equal(url.searchParams.get("redirect_uri"), home + "/callback");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.ok(url.searchParams.get("code_challenge"));
  const cookie = response.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/);
  assert.ok(
    cookie.includes("approval_login=" + url.searchParams.get("state") + "."),
  );
});
