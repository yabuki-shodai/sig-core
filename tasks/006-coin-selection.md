# 006 送金額と手数料を満たす入力を選択する

[タスク一覧](README.md) · 前提タスク　[003](003-spendable-utxos.md)、[005](005-fee-estimation.md)

## 対象

- [`apps/wallet-server/src/services`](<../apps/wallet-server/src/services>)
- [`packages/bitcoin/src`](<../packages/bitcoin/src>)

## 作業内容

- 候補から必要な入力を選び、入力数が変わるたびに手数料を再計算する。
- お釣りが少額すぎる場合の扱いを決め、最終的な手数料とお釣り額を返す。

## 完了条件

- [ ] 入力合計が送金額・手数料・お釣りの合計と一致する。
- [ ] 手数料分だけ足りないケースも残高不足になる。送金額を勝手に減らさない。
