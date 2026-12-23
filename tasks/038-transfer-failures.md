# 038 異常時に送金が成立しないことを確認する

[タスク一覧](README.md) · 前提タスク　[020](020-approval-review.md)、[035](035-transfer-status-ui.md)

## 対象

- [`apps/wallet-server/test`](<../apps/wallet-server/test>)
- [`apps/signer-server/test`](<../apps/signer-server/test>)
- [`apps/approval-server`](<../apps/approval-server>)

## 作業内容

- 却下、承認後の内容変更、片方のSigner停止、同じUTXOの競合、送信応答消失を模擬する。
- 各ケースで保存状態、予約、再試行結果、送信回数を確認する。

## 完了条件

- [ ] 却下・改変・片署名のケースで送信処理が呼ばれない。
- [ ] 再試行や再起動で別の取引が重複送信されない。
