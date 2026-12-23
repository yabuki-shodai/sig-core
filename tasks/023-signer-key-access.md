# 023 署名時に自分の鍵を利用できるようにする

[タスク一覧](README.md) · 前提タスク　[022](022-signer-contract.md)

## 対象

- [`apps/signer-server/src/clients/kms-client.ts`](<../apps/signer-server/src/clients/kms-client.ts>)
- [`apps/signer-server/src/repositories/wallet-repository.ts`](<../apps/signer-server/src/repositories/wallet-repository.ts>)
- [`infra/signer-server/modules/signer`](<../infra/signer-server/modules/signer>)

## 作業内容

- 各Signerが自身の暗号化済みシードと対応するKMS鍵を利用できるようにする。
- 署名処理の内部だけで鍵を使い、ログとエラー応答に秘密情報を残さない。

## 完了条件

- [ ] テスト用の鍵で既存の登録公開鍵との一致を確認できる。
- [ ] 別Signerの鍵、wallet-server、approval-serverからの復号が許可されない。
