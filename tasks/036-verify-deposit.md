# 036 Testnetで実入金と残高反映を確認する

[タスク一覧](README.md) · 前提タスク　なし

## 対象

- [`apps/wallet-admin`](<../apps/wallet-admin>)
- [`apps/wallet-server`](<../apps/wallet-server>)
- [`docs/infra`](<../docs/infra>)

## 作業内容

- TestnetのSignerペア、管理画面、wallet-server、Esploraの接続先を確認する。
- テスト用の受取アドレスに対する入金を確認し、未承認と承認後の残高・UTXO・履歴を照合する。

## 完了条件

- [ ] 同じtxidと金額が管理画面と照会先で一致する。
- [ ] 確認したネットワーク、手順、結果を秘密情報を含めずに記録する。
