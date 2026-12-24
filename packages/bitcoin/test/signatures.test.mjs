import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPsbt, finalizeTransaction, verifyPartialSignatures } from "../src/index.ts";
import fixture from "./fixtures/signing.json" with { type: "json" };

// テスト用の2鍵で受取・お釣りの2入力に署名した固定データ。
const { request, A, B } = fixture;
const [first, second] = A.signatures;

test("署名者ごとに全入力の署名を検証し、入力順で返す", () => {
  assert.deepEqual(verifyPartialSignatures(request, "A", { ...A, signatures: [second, first] }), A);
  assert.deepEqual(verifyPartialSignatures(request, "B", B), B);
});

test("異なる申請、案、署名者、余分な項目を拒否する", () => {
  for (const invalid of [
    null,
    {},
    B,
    { ...A, plan_id: "other" },
    { ...A, request_id: "other" },
    { ...B, signer_id: A.signer_id },
    { ...A, seed: "unexpected" },
  ]) {
    assert.throws(() => verifyPartialSignatures(request, "A", invalid));
  }
});

test("署名の重複、欠落、入力番号の範囲外を拒否する", () => {
  for (const signatures of [
    [first],
    [first, first],
    [first, second, first],
    [first, { ...second, input_index: 2 }],
    [first, { ...second, input_index: -1 }],
  ]) {
    assert.throws(() => verifyPartialSignatures(request, "A", { ...A, signatures }));
  }
});

test("別入力の署名、鍵の相違、不正なDER、SIGHASH_ALL以外を拒否する", () => {
  for (const override of [
    { signature: second.signature },
    { public_key: second.public_key },
    { signature: "30" + "00".repeat(32) + "01" },
    { signature: first.signature.slice(0, -2) + "02" },
    { signature: first.signature + "00" },
    { private_key: "unexpected" },
  ])
    assert.throws(() =>
      verifyPartialSignatures(request, "A", {
        ...A,
        signatures: [{ ...first, ...override }, second],
      }),
    );
});

test("承認された内容とPSBTの不一致を拒否する", () => {
  const { target } = request;
  for (const override of [
    { destination: target.plan.change.address },
    { plan: { ...target.plan, psbt: target.plan.psbt + "=" } },
  ]) {
    assert.throws(() =>
      verifyPartialSignatures({ ...request, target: { ...target, ...override } }, "A", A),
    );
  }
});

test("2入力の確定取引を署名の到着順によらず再現する", () => {
  const result = finalizeTransaction(request, { A, B });
  assert.equal(result.txid, "4e1fa518346cf9acf0493b96dcafedc224cf1141157cce543ac3e2c56037117f");
  // 固定データから各入力の公開鍵順に Witness を組み立てた取引の SHA-256。
  assert.equal(
    createHash("sha256").update(result.raw_tx, "hex").digest("hex"),
    "f4c1e786ed55ec2defbdcfd770e7c9ec1ccbd8da0b1e747665c47f51ec3814c1",
  );
  assert.deepEqual(
    finalizeTransaction(request, { B, A: { ...A, signatures: [second, first] } }),
    result,
  );
});

test("片方のみ、同じ署名者の使い回し、別の案、誤署名では確定できない", () => {
  for (const responses of [
    { A },
    { B },
    { A, B: A },
    { A, B: { ...B, plan_id: "another" } },
    { A: { ...A, signatures: [first, { ...second, signature: first.signature }] }, B },
  ])
    assert.throws(() => finalizeTransaction(request, responses));

  const changed = structuredClone(request);
  changed.target.destination = changed.target.plan.change.address;
  changed.target.plan.psbt = buildPsbt(
    changed.signers.A,
    changed.signers.B,
    changed.target,
    changed.target.plan,
  );
  assert.throws(() => finalizeTransaction(changed, { A, B }), /Invalid partial signature/);
});
