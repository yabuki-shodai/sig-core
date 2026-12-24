# 034 送信後の承認数と失敗を追跡する

[タスク一覧](README.md) · 前提タスク　[033](033-reconcile-broadcast.md)

## 対象

- [`apps/wallet-server/src/services`](<../apps/wallet-server/src/services>)
- [`apps/wallet-server/src/clients/esplora-client.ts`](<../apps/wallet-server/src/clients/esplora-client.ts>)
- [`apps/wallet-server/src/repositories/wallet-repository.ts`](<../apps/wallet-server/src/repositories/wallet-repository.ts>)

## 作業内容

- txidの照会結果から未承認・承認済み・失敗を判別し、状態と承認数を更新する。
- 再編成で承認状況が変わった場合と照会不能時の扱いを定める。

## 完了条件

- [ ] 未承認からブロック取り込み後の承認数増加まで追跡できる。
- [ ] 照会障害が取引の失敗として記録されない。使用済み入力が再選択されない。
