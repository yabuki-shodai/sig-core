# 025 SignerでPSBTと送金案の一致を確認する

[タスク一覧](README.md) · 前提タスク　[009](009-build-psbt.md)、[024](024-signer-approval.md)

## 対象

- [`apps/signer-server/src/blockchain/bitcoin`](<../apps/signer-server/src/blockchain/bitcoin>)
- [`packages/bitcoin/src`](<../packages/bitcoin/src>)

## 作業内容

- 入力の所有関係と導出位置、送金先、送金額、手数料、お釣りを承認内容と照合する。
- お釣りが登録済みのSignerペアで再現できることを確認する。

## 完了条件

- [ ] 承認時と同じ取引内容で両Signerの検証が成功する。
- [ ] 宛先変更、出力追加、手数料やお釣りの差し替えを個別のテストで拒否する。
