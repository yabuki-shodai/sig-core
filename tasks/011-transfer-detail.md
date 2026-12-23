# 011 送金申請の詳細取得APIを作る

[タスク一覧](README.md) · 前提タスク　[002](002-transfer-storage.md)、[010](010-prepare-transfer.md)

## 対象

- [`apps/wallet-server/src/handlers/wallet`](<../apps/wallet-server/src/handlers/wallet>)
- [`apps/wallet-server/src/services/transfer-requests.ts`](<../apps/wallet-server/src/services/transfer-requests.ts>)

## 作業内容

- ウォレットIDと申請IDから申請内容、送金案、手数料総額、お釣り、現在の状態を返す。
- 未作成の項目を区別し、申請一覧でも pending 以外の状態を返せるようにする。

## 完了条件

- [ ] 管理者と閲覧者が登録済みの申請を取得できる。
- [ ] 別ウォレットの申請、未認証、権限不足では内容が返らない。
