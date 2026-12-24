import assert from "node:assert/strict";
import { test } from "node:test";
import { HDKey } from "@scure/bip32";
import { Transaction, p2ms, p2wsh } from "@scure/btc-signer";
import { buildPsbt, multisigAddress, outputScript, testnetVersions } from "../src/index.ts";

const roots = [1, 2].map((n) => HDKey.fromMasterSeed(Buffer.alloc(32, n), testnetVersions));
const path = "m/48'/1'/0'/2'";
const [a, b] = roots.map((root, i) => ({
  id: String(i),
  network: "testnet",
  master_fingerprint: root.fingerprint.toString(16).padStart(8, "0"),
  derivation_path: path,
  account_extended_public_key: root.derive(path).publicExtendedKey,
}));
const request = { destination: "mfWyW5fc9NUj75YAnFgoRLrjxgLDn2MMth", amount_sats: 12000 };
const plan = {
  id: "plan",
  network: "testnet",
  inputs: [
    { txid: "01" + "ab".repeat(31), vout: 0, chain: 0, address_index: 0, value_sats: 10000 },
    { txid: "02" + "cd".repeat(31), vout: 3, chain: 1, address_index: 2, value_sats: 4000 },
  ],
  fee_sats: 300,
  change: { address: multisigAddress(a, b, 1, 3), address_index: 3, value_sats: 1700 },
};

test("受取とお釣りの各入力から2人の署名者の公開鍵と導出位置を復元できる", () => {
  const encoded = buildPsbt(a, b, request, plan);
  assert.equal(encoded, buildPsbt(b, a, request, plan));
  const tx = Transaction.fromPSBT(Buffer.from(encoded, "base64"));
  assert.equal(tx.inputsLength, 2);
  for (const [i, input] of plan.inputs.entries()) {
    const decoded = tx.getInput(i);
    assert.equal(Buffer.from(decoded.txid).toString("hex"), input.txid);
    assert.equal(decoded.index, input.vout);
    assert.equal(decoded.partialSig, undefined);
    assert.equal(decoded.witnessUtxo.amount, BigInt(input.value_sats));
    assert.equal(decoded.bip32Derivation.length, 2);
    const pubkeys = roots
      .map((root) => {
        const pair = decoded.bip32Derivation.find(
          ([, info]) => info.fingerprint === root.fingerprint,
        );
        assert.deepEqual(pair[1].path, [
          0x80000030,
          0x80000001,
          0x80000000,
          0x80000002,
          input.chain,
          input.address_index,
        ]);
        const expected = root.derive(
          path + "/" + input.chain + "/" + input.address_index,
        ).publicKey;
        assert.deepEqual(pair[0], expected);
        return expected;
      })
      .sort(Buffer.compare);
    const expected = p2wsh(p2ms(2, pubkeys));
    assert.deepEqual(decoded.witnessScript, expected.witnessScript);
    assert.deepEqual(decoded.witnessUtxo.script, expected.script);
  }
  assert.equal(tx.outputsLength, 2);
  assert.equal(tx.getOutput(0).amount, 12000n);
  assert.deepEqual(tx.getOutput(0).script, outputScript(request.destination, "testnet"));
  assert.equal(tx.getOutput(1).amount, 1700n);
  assert.deepEqual(tx.getOutput(1).script, outputScript(plan.change.address, "testnet"));
  assert.equal(tx.fee, 300n);
});

test("お釣りなしでは送金先だけを出力する", () => {
  const psbt = buildPsbt(a, b, { ...request, amount_sats: 13700 }, { ...plan, change: null });
  const tx = Transaction.fromPSBT(Buffer.from(psbt, "base64"));
  assert.equal(tx.outputsLength, 1);
  assert.equal(tx.getOutput(0).amount, 13700n);
  assert.equal(tx.fee, 300n);
});

test("手数料、ネットワーク、お釣り導出位置の不一致と入力の重複を拒否する", () => {
  for (const override of [
    { fee_sats: 299 },
    { network: "mainnet" },
    { change: { ...plan.change, address_index: 4 } },
    { inputs: [plan.inputs[0], plan.inputs[0]], fee_sats: 6300 },
  ])
    assert.throws(() => buildPsbt(a, b, request, { ...plan, ...override }));
});
