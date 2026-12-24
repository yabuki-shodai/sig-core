# 026 Signerごとに部分署名を作成する

[タスク一覧](README.md) · 前提タスク　[023](023-signer-key-access.md)、[025](025-signer-transaction.md)

## 対象

- [`apps/signer-server/src/services`](<../apps/signer-server/src/services>)
- [`apps/signer-server/src/blockchain/bitcoin`](<../apps/signer-server/src/blockchain/bitcoin>)

## 作業内容

- 検証済みのPSBTの対象入力に自分の署名を付け、部分署名を返す。
- 受取とお釣りに由来する入力が混在するケースに対応する。

## 完了条件

- [ ] テスト鍵A・Bがそれぞれ自分の対象入力だけに有効な署名を付ける。
- [ ] 片方の署名だけでは送金を確定できない。
