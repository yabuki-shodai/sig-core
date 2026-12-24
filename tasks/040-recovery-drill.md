# 040 本番入金前に復旧試験を実施する

[タスク一覧](README.md) · 前提タスク　[037](037-transfer-e2e.md)、[038](038-transfer-failures.md)、[039](039-recovery-procedure.md)

## 対象

- [`docs/infra`](<../docs/infra>)
- [`apps/signer-server`](<../apps/signer-server>)
- [`apps/wallet-server`](<../apps/wallet-server>)

## 作業内容

- 隔離した検証環境でSigner A・Bを個別に復元し、ウォレットと申請記録を復旧する。
- 既存の受取・お釣りアドレスを再現し、両署名によるテスト送金を確認する。

## 完了条件

- [ ] 復旧前後で既存アドレス・残高・送信済み取引の対応が一致する。
- [ ] 片方だけでは送金できず、復旧後に両署名でテスト送金できた記録が残る。
