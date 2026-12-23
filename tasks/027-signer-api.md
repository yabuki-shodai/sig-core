# 027 Signer A・Bの署名APIを公開する

[タスク一覧](README.md) · 前提タスク　[026](026-partial-signature.md)

## 対象

- [`apps/signer-server/src/handlers`](<../apps/signer-server/src/handlers>)
- [`infra/signer-server/modules/signer`](<../infra/signer-server/modules/signer>)

## 作業内容

- 署名処理をLambdaのハンドラーとAPI Gatewayに接続する。
- A・Bの呼び出し権限と宛先を分け、既存の鍵情報取得APIを維持する。

## 完了条件

- [ ] 許可された呼び出し元から両方のテスト用署名APIを呼べる。
- [ ] 権限のない呼び出しと別ウォレットへの依頼を拒否する。
