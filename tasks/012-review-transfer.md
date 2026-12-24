# 012 管理画面で送金案を作成・確認する

[タスク一覧](README.md) · 前提タスク　[010](010-prepare-transfer.md)、[011](011-transfer-detail.md)

## 対象

- [`apps/wallet-admin/src/app/(dashboard)/transfer-requests`](<../apps/wallet-admin/src/app/(dashboard)/transfer-requests>)
- [`apps/wallet-admin/src/clients/transfer-request-client.ts`](<../apps/wallet-admin/src/clients/transfer-request-client.ts>)

## 作業内容

- 申請一覧から詳細を開き、管理者が送金案を作成できるようにする。
- ネットワーク、宛先、送金額、手数料率と総額、お釣り、申請者を表示する。

## 完了条件

- [ ] 再読み込みしても保存した送金案と状態が表示される。
- [ ] 閲覧者に作成操作を出さず、残高不足や照会失敗を成功と表示しない。
