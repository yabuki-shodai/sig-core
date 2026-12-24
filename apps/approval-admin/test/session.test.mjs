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
const initial = {
  request_id: "transfer",
  wallet_id: "wallet",
  requested_by: "alice",
  destination: "tb1qexample",
  amount_sats: 1000,
  fee_rate_sat_vb: 2,
  status: "pending",
  decisions: [],
  plan: { id: "first", network: "testnet", fee_sats: 400, change: null },
};
let review = initial;
let outcome;
let posts = [];
const api = createServer(async (req, res) => {
  if (req.headers.authorization !== "Bearer " + valid)
    return res.writeHead(401).end();
  if (req.url === "/session")
    return res.end(JSON.stringify({ username: "reviewer" }));
  if (req.url === "/approvals")
    return res.end(JSON.stringify(review.status === "pending" ? [review] : []));
  if (req.url === "/approvals/transfer/first")
    return res.end(JSON.stringify(review));
  if (
    req.url === "/approvals/transfer/first/decisions" &&
    req.method === "POST"
  ) {
    let body = "";
    for await (const chunk of req) body += chunk;
    const vote = JSON.parse(body);
    posts.push(vote);
    if (outcome === 401) return res.writeHead(401).end();
    const decision = outcome === 409 ? "reject" : vote.decision;
    const username = outcome === 409 ? "another" : "reviewer";
    const decisions = [
      ...review.decisions,
      { decision, username, decided_at: "2026-12-01T00:00:00Z" },
    ];
    review = {
      ...review,
      decisions,
      status:
        decision === "reject"
          ? "rejected"
          : decisions.length === 2
            ? "approved"
            : "pending",
    };
    res.writeHead(outcome);
    return res.end(JSON.stringify(review));
  }
  res.writeHead(404).end();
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

const cookie = "approval_session=" + valid;
const detail = "/?request=transfer&plan=first";
async function screen(path) {
  return (await fetch(home + path, { headers: { cookie } })).text();
}

async function vote(decision, status) {
  outcome = status;
  posts = [];
  const html = await screen(detail);
  const form = html.match(
    /<form[^>]*>(?:(?!<\/form>)[\s\S])*?name="decision"/,
  )?.[0];
  assert.ok(form);
  const body = new FormData();
  for (const match of form.matchAll(/name="([^"]+)"(?: value="([^"]*)")?/g))
    body.set(match[1], match[2] ?? "");
  assert.equal(body.get("request"), "transfer");
  assert.equal(body.get("plan"), "first");
  body.set("decision", decision);
  const response = await fetch(home + detail, {
    method: "POST",
    headers: { origin: home, cookie },
    redirect: "manual",
    body,
  });
  assert.equal(response.status, 303);
  assert.deepEqual(posts, [{ decision }]);
  return response;
}

test("一覧・詳細で申請内容を確認し、本人と判断済みの操作を隠す", async () => {
  review = { ...initial, requested_by: "reviewer" };
  assert.match(await screen("/"), /tb1qexample/);
  const own = await screen(detail);
  assert.match(own, /申請者本人/);
  assert.doesNotMatch(own, /承認する/);
  review = initial;
  await vote("approve", 200);
  const page = await screen(detail);
  assert.match(page, /もう1人/);
  assert.doesNotMatch(page, /却下する/);
});

test("承認・却下後に最新の結果と判断者を表示する", async () => {
  for (const decision of ["approve", "reject"]) {
    review = {
      ...initial,
      decisions: [
        {
          username: "bob",
          decision: "approve",
          decided_at: "2026-11-30T23:00:00Z",
        },
      ],
    };
    const response = await vote(decision, 200);
    const html = await screen(response.headers.get("location"));
    assert.match(html, decision === "approve" ? /承認済み/ : /却下/);
    assert.match(html, /reviewer/);
    assert.match(html, /bob/);
    assert.doesNotMatch(html, /承認する/);
  }
});

test("競合時は先に確定した却下と判断者を表示し、失効時はセッションを削除する", async () => {
  review = initial;
  const response = await vote("approve", 409);
  const html = await screen(response.headers.get("location"));
  assert.match(html, /すでに判断済み/);
  assert.match(html, /another/);
  assert.match(html, /却下/);
  assert.doesNotMatch(html, /承認済み/);
  review = initial;
  const expired = await vote("approve", 401);
  assert.match(expired.headers.get("set-cookie"), /approval_session=;/);
});
