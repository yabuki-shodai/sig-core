# 015 承認対象と判断履歴を保存する

[タスク一覧](README.md) · 前提タスク　[010](010-prepare-transfer.md)、[013](013-approval-rules.md)

## 対象

- [`apps/approval-server/src`](<../apps/approval-server/src>)
- [`packages/types/src`](<../packages/types/src>)

## 作業内容

- 申請IDと送金案の識別子に、承認時に確認する送金内容を関連付けて保存する。
- 判断者、判断内容、日時を記録し、送金案が差し替わったときに旧承認を区別する。

## 完了条件

- [ ] 再起動後も対象の送金案と判断履歴を復元できる。
- [ ] 別の送金案に既存の承認が引き継がれない。
