# 024 Signer自身が承認結果を照合する

[タスク一覧](README.md) · 前提タスク　[018](018-approval-decision.md)、[022](022-signer-contract.md)

## 対象

- [`apps/signer-server/src`](<../apps/signer-server/src>)
- [`apps/approval-server/src`](<../apps/approval-server/src>)

## 作業内容

- 各Signerが承認サービスから対象の承認結果を確認する経路を作る。
- 申請ID、送金案、ネットワークと承認の確定状態を照合する。

## 完了条件

- [ ] 承認済みの同一案だけが照合に成功する。
- [ ] 依頼元の自己申告だけでは署名できず、承認先の障害時も処理を中断する。
