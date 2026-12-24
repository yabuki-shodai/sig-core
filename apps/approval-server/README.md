# 送金承認 API

wallet-server から送金案を受け付け、承認者の判断を SQLite に記録する。申請者本人は判断できない。異なる 2 人の承認で確定し、1 人の却下で終了する。詳細は[業務承認の設計](../../docs/architecture/bitcoin-2-of-2.md#業務承認)を参照する。

## ローカル設定

WSL で Node.js 24 と pnpm を使用する。以下は Testnet 用のポート割り当て。開発環境を外部に公開しない。

| サービス | ポート | 接続先 |
| --- | --- | --- |
| wallet-admin | 3001 | wallet-server（3000） |
| wallet-server | 3000 | approval-server（3101） |
| approval-admin | 3100 | approval-server（3101）と Cognito |
| approval-server | 3101 | Cognito とローカルの承認 DB |

`apps/approval-server/.env` を新規環境で用意する。空欄は利用環境の設定から補う。ファイルは所有者だけが読めるようにし、リポジトリや作業ログに値を残さない。

```dotenv
PORT=3101
BITCOIN_NETWORK=testnet
APPROVAL_DB_PATH=approval-testnet.sqlite
COGNITO_USER_POOL_ID=
COGNITO_CLIENT_ID=
APPROVAL_WALLET_TOKEN=
APPROVAL_SIGNER_A_TOKEN=
APPROVAL_SIGNER_B_TOKEN=
```

- `PORT` 未指定時は 3000 で wallet-server と競合する。`APPROVAL_DB_PATH` は起動ディレクトリ基準で、既定は `approval.sqlite`。既存環境では元の DB を指定する。ネットワーク別に DB を分け、wallet-admin、wallet-server、approval-server、Signer A・B の `BITCOIN_NETWORK` を一致させる。
- `COGNITO_USER_POOL_ID` は [wallet-server](../wallet-server/COGNITO.md) と共通にする。`COGNITO_CLIENT_ID` は [approval-admin](../approval-admin/README.md) と同じ承認専用の公開クライアントを指定する。wallet-server のクライアントとは分ける。承認担当者を `approver` グループに追加する。
- 承認画面では認可コードフローと PKCE を使う。コールバックは `http://localhost:3100/callback`、サインアウト先は `http://localhost:3100/`。承認 API は Cognito のアクセストークンを検証する。

## サービス間の認証

呼び出し元ごとに異なる、空白を含まない秘密のトークンを用意する。各行の保管先に対応する approval-server の設定値と同じトークンを保管し、他の行と共有しない。複数サービスに一致するトークンは拒否される。ブラウザや管理画面には配布しない。

| 呼び出し元 | トークンの保管先 | approval-server の設定 | 許可する操作 |
| --- | --- | --- | --- |
| wallet-server | `APPROVAL_WALLET_TOKEN` | `APPROVAL_WALLET_TOKEN` | 提出、照会 |
| Signer A | A 専用の SSM Parameter Store `SecureString` | `APPROVAL_SIGNER_A_TOKEN` | 照会のみ |
| Signer B | B 専用の SSM Parameter Store `SecureString` | `APPROVAL_SIGNER_B_TOKEN` | 照会のみ |

Signer の環境変数 `APPROVAL_TOKEN_PARAMETER_ARN` には、自分専用のパラメータの ARN を設定する。トークン本体は Signer の環境変数に入れない。[署名関数の実行ロール](../../infra/signer-server/modules/signer/lambda.tf)に対象の ARN への `ssm:GetParameter` を許可する。[SSM クライアント](../signer-server/src/clients/ssm-client.ts)が実行時に復号を指定して取得し、返された ARN と型、値を検証する。

内部 API は `POST /internal/approvals` で提出し、`GET /internal/approvals/:requestId/:planId` で照会する。各呼び出し元は自分のトークンを Bearer 認証で渡す。

[wallet-server の設定例](../wallet-server/.env.example)と approval-admin の `APPROVAL_API_ORIGIN` はローカルでは `http://localhost:3101` に設定する。Signer の `APPROVAL_API_ORIGIN` は各実行環境から到達できる同一の承認 API の HTTPS オリジンを指定する。Signer は HTTP を受け付けない。いずれもパスや認証情報を含めない。

## 起動と確認

リポジトリのルートで実行する。`approval-server` の起動スクリプトでは `.env` を自動で読み込まないため、ビルド後に読み込むファイルを明示する。

```bash
pnpm install --frozen-lockfile
pnpm --filter approval-server build
pnpm --filter approval-server exec node --env-file=.env dist/main.js
```

別の端末で `pnpm --filter approval-admin dev -p 3100` を実行する。[ウォレット側の起動手順](../wallet-admin/README.md)に従い、wallet-server と wallet-admin も起動する。

1. 試験用の承認者でログインし、`GET /session` で検証されたユーザー名と承認待ち一覧を確認する。
2. 管理者が試験用の送金案を承認依頼し、承認画面で同じ申請 ID、案 ID、送金先、金額、手数料を照合する。
3. 申請者以外の承認者が判断し、管理者が送金申請の詳細で「承認結果を同期」を実行する。1 人目の承認では承認待ち、2 人目の承認で承認済みになることを確認する。却下は別の試験用申請で確認する。

自動テストと静的検査はリポジトリのルートで実行する。

```bash
pnpm --filter approval-server test
pnpm --filter approval-server test:e2e
pnpm --filter approval-server exec tsc --noEmit
pnpm --filter approval-server lint
```
