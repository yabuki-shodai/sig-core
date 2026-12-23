# 001 送金申請の状態遷移を定義する

[タスク一覧](README.md) · 前提タスク　なし

## 対象

- [`apps/wallet-server/src/dto/transfer-request.ts`](<../apps/wallet-server/src/dto/transfer-request.ts>)
- [`packages/types/src`](<../packages/types/src>)

## 作業内容

- 既存の pending から送金案作成、承認、署名、送信、着金確認までの状態を整理する。
- 却下、再試行できる失敗、送信結果不明の扱いを決め、各操作の実行者と遷移先を表にする。

## 完了条件

- [ ] 既存の pending を読み込める。
- [ ] 承認前の署名や却下後の送信など、拒否する遷移をテストで示せる。
