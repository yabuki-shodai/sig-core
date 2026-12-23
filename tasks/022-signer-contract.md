# 022 Signerへの署名依頼と応答の型を決める

[タスク一覧](README.md) · 前提タスク　[009](009-build-psbt.md)、[015](015-approval-storage.md)

## 対象

- [`packages/types/src`](<../packages/types/src>)
- [`apps/signer-server/src/dto`](<../apps/signer-server/src/dto>)

## 作業内容

- 署名対象のネットワーク、ウォレット、申請、送金案、PSBTの対応を定義する。
- 応答には署名者と対象入力を識別できる情報を含める。

## 完了条件

- [ ] Signer A・B の両方で同じテストデータを読み書きできる。
- [ ] 秘密鍵やシードをリクエストとレスポンスに含めない。
