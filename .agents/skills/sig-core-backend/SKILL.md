---
name: sig-core-backend
description: SigCore の wallet-server、signer-server、approval-server で API、業務処理、永続化、外部連携を実装・修正・レビューするときに使う。
---

# SigCore バックエンド規約

## 配置と責務

対象アプリの `src/` を基準に、変更に必要な場所だけを使う。

| 配置 | 責務 | 既存例 |
| --- | --- | --- |
| `handlers/<機能>/` | HTTP 入力、権限の指定、応答の組み立て | `handlers/wallet/create-handler.ts` |
| `services/` | 業務判断と処理の組み合わせ | `services/create-wallet.ts` |
| `repositories/` | DB の読み書き、整合性制約、トランザクション | `repositories/wallet-repository.ts` |
| `clients/` | 外部 API や AWS SDK との通信 | `clients/signer-client.ts` |
| `auth/` | 認証・認可 | `auth/auth.guard.ts` |
| `configs/` | 設定値の取得と検証 | `configs/bitcoin.ts` |
| `dto/` | アプリ固有の入出力型 | `dto/wallet-response.ts` |
| `errors/` | アプリ固有のエラー | `errors/wallet-error.ts` |

## 実装判断

- NestJS では既存の Controller、Guard、依存注入に合わせる。Lambda では既存の関数形式とレスポンス処理に合わせる。単純な読み取りに、呼び出しを転送するだけの中間層を増やさない。
- SQL や DynamoDB の操作は Repository にまとめる。HTTP ヘッダーやレスポンスの生成は Handler で扱う。業務判断を Client に分散させない。
- 例として、お釣りアドレス発行では Handler が権限とネットワークを確認し、Service が鍵とアドレスを検証し、Repository が採番と保存を同じトランザクションで処理する。
- ウォレット変更時は [2-of-2 の基本設計](../../../docs/architecture/bitcoin-2-of-2.md) の該当箇所を確認する。シードや秘密鍵を Signer の外へ渡さない。トークンや鍵をログに出さない。
- 更新 API では再試行時の期待動作を確認する。ウォレット登録は同じペアなら既存結果を返し、お釣りアドレス発行は成功ごとに新しい番号を使う。

## 検証

変更した業務ルールは既存の単体テストで、権限・HTTP 応答・保存結果は該当する結合テストで確認する。障害時に部分保存や誤った成功応答が起きないことも対象にする。
