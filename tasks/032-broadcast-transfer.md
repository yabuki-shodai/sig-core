# 032 送金申請から確定済み取引を送信する

[タスク一覧](README.md) · 前提タスク　[021](021-sync-approval.md)、[029](029-finalize-transaction.md)、[031](031-broadcast-client.md)

## 対象

- [`apps/wallet-server/src/services`](<../apps/wallet-server/src/services>)
- [`apps/wallet-server/src/handlers/wallet`](<../apps/wallet-server/src/handlers/wallet>)
- [`apps/wallet-server/src/repositories/wallet-repository.ts`](<../apps/wallet-server/src/repositories/wallet-repository.ts>)

## 作業内容

- 承認と両署名を確認し、送信対象の取引とtxidを保存してから送信する。
- 同じ申請への並行操作を制御し、結果を永続化する。

## 完了条件

- [ ] 成功した申請に送信日時とtxidが記録される。
- [ ] 未承認・署名不足・別取引の送信と二重実行を防げる。
