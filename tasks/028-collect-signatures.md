# 028 承認済み送金案の署名を収集する

[タスク一覧](README.md) · 前提タスク　[021](021-sync-approval.md)、[027](027-signer-api.md)

## 対象

- [`apps/wallet-server/src/clients/signer-client.ts`](<../apps/wallet-server/src/clients/signer-client.ts>)
- [`apps/wallet-server/src/services`](<../apps/wallet-server/src/services>)
- [`apps/wallet-server/src/repositories/wallet-repository.ts`](<../apps/wallet-server/src/repositories/wallet-repository.ts>)

## 作業内容

- 承認済みの同じ送金案をAとBに渡し、署名結果を申請と署名者ごとに保存する。
- 一方が失敗した場合は既存の署名と不足分を識別できるようにする。

## 完了条件

- [ ] 両方の応答が同じ送金案に関連付いている。
- [ ] 片方の停止や同じ署名者の重複応答で署名完了にならない。
