# 030 管理画面に実際の署名進捗を表示する

[タスク一覧](README.md) · 前提タスク　[011](011-transfer-detail.md)、[028](028-collect-signatures.md)、[029](029-finalize-transaction.md)

## 対象

- [`apps/wallet-admin/src/app/(dashboard)/signing-requests`](<../apps/wallet-admin/src/app/(dashboard)/signing-requests>)
- [`apps/wallet-server/src/handlers/wallet`](<../apps/wallet-server/src/handlers/wallet>)

## 作業内容

- 署名リクエスト画面のデモデータを保存済みの署名状態に置き換える。
- 申請IDから署名待ち、片方のみ完了、両方完了、失敗を確認できるようにする。

## 完了条件

- [ ] 件数と署名者の状態がサーバーの記録に一致する。
- [ ] 署名失敗と送信済みを区別して表示できる。
