# 039 復旧に必要なデータと手順を整理する

[タスク一覧](README.md) · 前提タスク　[002](002-transfer-storage.md)、[023](023-signer-key-access.md)

## 対象

- [`docs/architecture/bitcoin-2-of-2.md`](<../docs/architecture/bitcoin-2-of-2.md>)
- [`docs/infra`](<../docs/infra>)
- [`apps/wallet-server/src/repositories/wallet-repository.ts`](<../apps/wallet-server/src/repositories/wallet-repository.ts>)
- [`infra/signer-server/modules/signer`](<../infra/signer-server/modules/signer>)

## 作業内容

- Signerごとの暗号化済みシードと対応するKMS鍵、ウォレットの公開情報、導出位置、申請・送信記録の復旧手順を作る。
- 鍵の不一致やSigner停止を検知した場合の新規発行・送金停止と既存情報の確認手順を定める。

## 完了条件

- [ ] A・Bごとの復旧元と必要な権限、復旧後の照合項目が分かる。
- [ ] 新しい鍵で既存資金を復旧できると誤認させず、秘密情報を手順書に含めない。
