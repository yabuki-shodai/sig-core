# 037 Testnetで申請から着金確認まで通す

[タスク一覧](README.md) · 前提タスク　[020](020-approval-review.md)、[035](035-transfer-status-ui.md)、[036](036-verify-deposit.md)

## 対象

- [`apps/wallet-admin`](<../apps/wallet-admin>)
- [`apps/wallet-server`](<../apps/wallet-server>)
- [`apps/approval-admin`](<../apps/approval-admin>)
- [`apps/approval-server`](<../apps/approval-server>)
- [`apps/signer-server`](<../apps/signer-server>)

## 作業内容

- テスト用資金で申請、承認、両署名、送信、承認数の反映を順に確認する。
- お釣りありとなしを確認し、お釣りの出力を次の送金に使う。

## 完了条件

- [ ] 送信先の受取額とウォレットの残高差が手数料を含めて一致する。
- [ ] 同じ取引を二重に表示せず、各工程を申請IDとtxidから追跡できる。
