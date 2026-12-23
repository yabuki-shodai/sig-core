# 035 申請画面で送金結果を確認する

[タスク一覧](README.md) · 前提タスク　[012](012-review-transfer.md)、[021](021-sync-approval.md)、[030](030-signature-view.md)、[034](034-confirmation-tracking.md)

## 対象

- [`apps/wallet-admin/src/app/(dashboard)/transfer-requests`](<../apps/wallet-admin/src/app/(dashboard)/transfer-requests>)
- [`apps/wallet-admin/src/dto/transfer-request.ts`](<../apps/wallet-admin/src/dto/transfer-request.ts>)

## 作業内容

- 一覧と詳細に承認、署名、送信、承認数の各状態を反映し、txidを入出金履歴と対応付ける。
- 却下や失敗、結果不明時に現在の状況を表示する。

## 完了条件

- [ ] 再読み込み後も各段階の結果とtxidが表示される。
- [ ] 申請保存だけで送信済みにならず、閲覧者は送金操作を実行できない。
