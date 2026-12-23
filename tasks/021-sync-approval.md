# 021 承認結果を送金申請に反映する

[タスク一覧](README.md) · 前提タスク　[007](007-reserve-inputs.md)、[018](018-approval-decision.md)

## 対象

- [`apps/wallet-server/src/services`](<../apps/wallet-server/src/services>)
- [`apps/approval-server/src`](<../apps/approval-server/src>)
- [`apps/wallet-admin/src/components/approvals`](<../apps/wallet-admin/src/components/approvals>)

## 作業内容

- 申請と送金案を照合して承認結果を取得し、管理画面の承認デモデータを置き換える。
- 却下時は対象の入力予約を解放し、未承認・却下の案を署名処理から除外する。

## 完了条件

- [ ] 承認済みの該当案だけが署名工程に進む。
- [ ] 承認サービスの停止や結果の不一致で署名が開始されない。
