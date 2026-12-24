import assert from "node:assert/strict";
import test from "node:test";
import {
  parseDetail,
  validRequest,
  planOperation,
  signatureProgress,
  transferStatuses,
  transactionOperation,
  transferProgress,
  requestsByTxid,
} from "../src/dto/transfer-request.ts";

const row = {
  wallet_id: "wallet",
  id: "request",
  network: "testnet",
  amount_sats: 1000,
  fee_rate_sat_vb: 1,
  requested_by: "admin",
  created_at: "2026-01-01T00:00:00Z",
  destination: "dest",
  status: "pending",
  signatures: { A: "pending", B: "pending" },
  txid: null,
  broadcast_at: null,
  confirmations: 0,
  plan: null,
};
const plan = {
  id: "plan",
  network: "testnet",
  change: null,
  fee_sats: 250,
  psbt: "hidden",
};
const parse = (data) => parseDetail(data, "wallet", "request", "testnet");

test("申請一覧は作成済みの状態を許可し、不明な状態を拒否する", () => {
  assert.ok(validRequest({ ...row, status: "prepared" }, "wallet"));
  for (const status of ["other", "constructor", null]) {
    assert.equal(validRequest({ ...row, status }, "wallet"), false);
  }
});

test("未作成とお釣りなしを区別し、表示用の案にPSBTを含めない", () => {
  assert.equal(parse(row).plan, null);
  const result = parse({ ...row, status: "prepared", plan });
  assert.deepEqual(result.plan, { id: "plan", fee_sats: 250, change: null });
});

test("申請やネットワークの不一致、送金案の欠落、不正な金額を拒否する", () => {
  for (const invalid of [
    { wallet_id: "other" },
    { id: "other" },
    { network: "mainnet" },
    { status: "prepared" },
    { plan },
    { status: "prepared", plan: { ...plan, network: "mainnet" } },
    { status: "prepared", plan: { ...plan, fee_sats: -1 } },
    {
      status: "prepared",
      plan: {
        ...plan,
        change: { address: "change", address_index: 0, value_sats: 0 },
      },
    },
  ])
    assert.throws(() => parse({ ...row, ...invalid }), SyntaxError);
});

test("承認待ちになっても同じ送金案IDと表示内容を保持する", () => {
  const prepared = parse({ ...row, status: "prepared", plan });
  const submitted = parse({ ...row, status: "awaiting_approval", plan });
  assert.equal(submitted.status, "awaiting_approval");
  assert.equal(submitted.plan.id, "plan");
  assert.deepEqual(submitted.plan, prepared.plan);
});

test("管理者だけが承認待ちの送金案を同期できる", () => {
  assert.equal(planOperation("awaiting_approval", true), "sync");
  assert.equal(planOperation("awaiting_approval", false), null);
  assert.equal(planOperation("prepared", true), "submit");
  assert.equal(planOperation("pending", true), "prepare");
  for (const status of ["rejected", "failed"])
    assert.equal(planOperation(status, true), null);
});

test("管理者のみ承認済みと署名中の申請から署名を依頼できる", () => {
  for (const status of Object.keys(transferStatuses)) {
    assert.equal(planOperation(status, false), null);
    assert.equal(
      planOperation(status, true) === "sign",
      status === "approved" || status === "signing",
    );
  }
});

test("署名対象と署名者別の進捗を区別する", () => {
  for (const status of ["pending", "prepared", "awaiting_approval", "rejected"])
    assert.equal(signatureProgress({ ...row, status }), null);
  assert.equal(
    signatureProgress({ ...row, status: "approved" }).progress,
    "0 / 2",
  );
  assert.deepEqual(
    signatureProgress({
      ...row,
      status: "signing",
      signatures: { A: "failed", B: "signed" },
    }),
    {
      progress: "1 / 2",
      signerA: "署名失敗",
      signerB: "署名済み",
    },
  );
  for (const status of ["signed", "broadcast", "confirmed"]) {
    assert.equal(
      signatureProgress({
        ...row,
        status,
        signatures: { A: "signed", B: "signed" },
      }).progress,
      "2 / 2",
    );
  }
  assert.notEqual(transferStatuses.signed, transferStatuses.broadcast);
});

test("署名欄の欠落や不正値を拒否する", () => {
  for (const signatures of [
    null,
    {},
    { A: "signed", B: "other" },
    { A: "constructor", B: "pending" },
  ]) {
    assert.equal(validRequest({ ...row, signatures }, "wallet"), false);
  }
});

const signed = {
  ...row,
  signatures: { A: "signed", B: "signed" },
  txid: "a".repeat(64),
  status: "signed",
};

test("管理者が両署名取得後、未送信の取引だけを送信できる", () => {
  for (const status of Object.keys(transferStatuses)) {
    const data = { ...signed, status };
    assert.equal(transactionOperation(data, false), null);
    assert.equal(
      transactionOperation(data, true) === "broadcast",
      status === "signed",
    );
    assert.equal(
      transactionOperation(data, true) === "refresh",
      ["broadcasting", "broadcast_unknown", "broadcast", "confirmed"].includes(
        status,
      ),
    );
  }
  assert.equal(
    transactionOperation(
      { ...signed, signatures: { A: "signed", B: "failed" } },
      true,
    ),
    null,
  );
  assert.equal(transactionOperation({ ...signed, txid: null }, true), null);
  assert.equal(
    transactionOperation({ ...signed, broadcast_at: row.created_at }, true),
    null,
  );
});

test("送金申請・署名確定・結果不明を送信済みとして表示しない", () => {
  assert.equal(transferProgress(row).broadcast, "未送信");
  assert.equal(transferProgress(signed).broadcast, "未送信");
  assert.equal(
    transferProgress({ ...row, status: "rejected" }).approval,
    "却下",
  );
  assert.equal(
    transferProgress({ ...signed, status: "broadcast_unknown" }).broadcast,
    "送信結果不明",
  );
  assert.equal(
    transferProgress({ ...signed, status: "failed" }).broadcast,
    "送信失敗",
  );
  assert.equal(
    transferProgress({ ...signed, status: "broadcast" }).confirmations,
    0,
  );
  assert.equal(
    transferProgress({ ...signed, status: "confirmed", confirmations: 4 })
      .confirmations,
    4,
  );
});

test("保存済みの取引IDと一致する履歴にだけ申請を紐付ける", () => {
  const map = requestsByTxid([row, signed]);
  assert.equal(map.size, 1);
  assert.equal(map.get(signed.txid), signed.id);
  assert.equal(map.get("b".repeat(64)), undefined);
  assert.equal(requestsByTxid([]).size, 0);
});
