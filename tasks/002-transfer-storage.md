# 002 送金案と状態を保存する

[タスク一覧](README.md) · 前提タスク　[001](001-transfer-states.md)

## 対象

- [`apps/wallet-server/src/repositories/wallet-repository.ts`](<../apps/wallet-server/src/repositories/wallet-repository.ts>)

## 作業内容

- 既存の transfer_requests に送金案、選択した入力、手数料、現在の状態を関連付ける。
- 申請IDと更新前の状態を条件に書き込み、競合を検出する。

## 完了条件

- [ ] 既存DBから移行しても登録済み申請とウォレットが残る。
- [ ] 同じ状態を起点にした競合更新のうち一方だけが成功する。
