# 003 送金に使えるUTXOを抽出する

[タスク一覧](README.md) · 前提タスク　[001](001-transfer-states.md)

## 対象

- [`apps/wallet-server/src/services/get-wallet.ts`](<../apps/wallet-server/src/services/get-wallet.ts>)
- [`apps/wallet-server/src/services/wallet-addresses.ts`](<../apps/wallet-server/src/services/wallet-addresses.ts>)

## 作業内容

- 既存の残高照会から受取・お釣り両方の出力を取得し、金額と導出位置を保持する。
- 未承認出力を使える条件を明文化し、使用済み・重複・条件外の出力を除く。

## 完了条件

- [ ] 受取とお釣りの出力を txid と vout の組で識別できる。
- [ ] 一部の照会に失敗した場合、部分的な候補で送金案を作成しない。
