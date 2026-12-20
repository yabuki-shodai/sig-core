# wallet-server の Cognito 設定

wallet-server が Cognito の API を呼び出します。ユーザーとグループは AWS 側で管理します。

## 開発用プールを Terraform で用意する場合

[dev の定義](../../infra/wallet-server/environments/dev/main.tf) は東京リージョンに専用プール、アプリクライアント、2つのグループを作成します。Signer とは別のローカル state を使用します。state と plan はシークレットを含むため共有やコミットを避け、同一の state で管理してください。AWS の利用料金が発生する場合があります。

Signer と同様に、dev と prod でディレクトリを分け、共通の [wallet モジュール](../../infra/wallet-server/modules/wallet) を使用します。各環境の `terraform.tfvars` にある `wallets` のキーと workspace 名を合わせます。以下の例では `wallet` を使います。

リポジトリのルートで実行します。AWS アカウントと変更対象を確認し、作成する場合だけ apply します。

```bash
export AWS_PROFILE=developer
aws sts get-caller-identity
dev=infra/wallet-server/environments/dev
cp -n "$dev/terraform.tfvars.example" "$dev/terraform.tfvars"
terraform -chdir="$dev" init
terraform -chdir="$dev" workspace select -or-create wallet
terraform -chdir="$dev" validate
terraform -chdir="$dev" plan
terraform -chdir="$dev" apply
```

AWS に接続せずに Terraform の設定を検証する場合は、初期化後に `TF_WORKSPACE=default terraform -chdir=infra/wallet-server/environments/dev test` を実行します（Terraform 1.7 以上）。

## 既存のユーザープールを使う場合

- ユーザー名でサインインするプールを用意し、自己登録を無効にします。メールなどの必須属性はユーザー作成時に設定してください。
- MFA は必須、認証方法は認証アプリ（TOTP）にします。デバイス記憶は無効にします。SMS・メール認証には対応していません。
- クライアントシークレット付きの専用アプリクライアントを作り、明示的な認証フローは `ALLOW_USER_PASSWORD_AUTH` のみにします。トークン失効を有効にします。アクセストークンの既定の有効期間はこのプロジェクトでは15分です。
- グループ `wallet-admin` と `wallet-reader` を作成します。管理者が仮パスワード付きでユーザーを発行し、いずれかのグループに追加します。未所属のユーザーは拒否されます。

## 起動設定

[.env.example](.env.example) を参考に、`apps/wallet-server/.env` またはプロセスの環境変数に次の4項目を設定します。プロセスの環境変数が優先されます。シークレットは Git に含めないでください。

| 変数 | 値 |
| --- | --- |
| WALLET_SERVER_API_KEY | wallet-admin のサーバー側と共有する環境ごとのランダムなキー |
| COGNITO_USER_POOL_ID | リージョンを含むユーザープール ID |
| COGNITO_CLIENT_ID | 専用アプリクライアント ID |
| COGNITO_CLIENT_SECRET | 専用アプリクライアントのシークレット |

Terraform で作成した場合、対象の環境と workspace の出力 `user_pool_id`、`client_id`、`client_secret` がそれぞれの設定値です。Cognito のリージョンはプール ID から取得します。

### ユーザー作成

[scripts/create-user.ts](scripts/create-user.ts) は `COGNITO_USER_POOL_ID` で指定したプールを使用します。ユーザーを作成するときだけ、次の2項目も設定します。Terraform の実行環境や state は不要です。

| 変数 | 値 |
| --- | --- |
| COGNITO_USERNAME | 作成するユーザー名 |
| COGNITO_GROUP | 閲覧のみは `wallet-reader`、ウォレット登録も許可する場合は `wallet-admin` |

リポジトリのルートから実行します。以下は作成対象を今回だけ指定する例です。

```bash
AWS_PROFILE=developer COGNITO_USERNAME=yamada COGNITO_GROUP=wallet-reader \
  pnpm --filter wallet-server create-user
```

仮パスワードの入力前に、表示されたプール ID、ユーザー名、グループを確認してください。仮パスワードは非表示で入力します。12文字以上で大文字・小文字・数字・記号を含めてください。招待メールは送信しません。初回ログイン時に7日以内に変更してください。

同名のユーザーが既にいる場合は、パスワードも権限も変更しません。作成後にグループ追加だけが失敗した場合は、Cognito コンソールで所属グループを設定してください。実行には対象プールの `cognito-idp:AdminCreateUser` と `cognito-idp:AdminAddUserToGroup` が必要です。

### ローカルでの起動

wallet-admin と wallet-server に同じ `WALLET_SERVER_API_KEY` を設定し、リポジトリのルートから実行します。

```bash
pnpm --filter wallet-server... build
cd apps/wallet-server
node --env-file-if-exists=.env dist/main.js
```

別ターミナルで [wallet-admin](../wallet-admin/README.md) を起動します。空の DB でのログインと一覧確認には Signer は不要です。登録には [2台の Signer の設定](../../docs/architecture/bitcoin-2-of-2.md) が必要です。

## 認証と権限

全 API で `X-API-Key` が必要です。wallet-admin のサーバーがこのヘッダーを付けます。キーは環境ごとに `openssl rand -hex 32` などで生成し、ブラウザやログに公開しないでください。ローカルホスト以外との通信には HTTPS を使います。変更時は両アプリの設定を揃えて再起動します。

`ApiKeyGuard` がキーなし・不一致のリクエストを 401 で拒否します。`@SkipJwt()` はユーザー JWT の検証だけを省略します。

`POST /auth/login` に `user` と `password` を送信します。追加認証中の応答には `user`、`session`、`step` が含まれます。各ステップで最新の値を使用します。

| step | 次のリクエスト |
| --- | --- |
| NEW_PASSWORD_REQUIRED | `POST /auth/new-password` に user、session、新しい password |
| MFA_SETUP | 返された secret を認証アプリに登録し、`POST /auth/mfa` に user、session、step、6桁の code |
| SOFTWARE_TOKEN_MFA | `POST /auth/mfa` に user、session、step、6桁の code |

MFA 完了後は `accessToken` と検証済み JWT の `exp` に一致する `expiresAt`（Unix 秒）だけを返します。操作による期限の延長はありません。パスワード、トークン、MFA 登録情報をログに残さないでください。

[Cognito は認証時に更新トークンも発行します](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-using-the-refresh-token.html)。SigCore はその値を保存・返却・使用しません。Terraform ではプロバイダーの既定の30日を避け、有効期間を60分とアクセストークンの有効期間のうち長い方に制限します。

保護された API には `Authorization: Bearer <accessToken>` を指定します。グローバル Guard が署名、期限、発行元のユーザープール、クライアント ID、トークン種別、グループを検証します。ローカルの署名検証だけでは失効を検知できないため、リクエストごとに Cognito の [GetUser](https://docs.aws.amazon.com/cognito-user-identity-pools/latest/APIReference/API_GetUser.html) でも確認します。失効時は 401、権限不足は 403 です。Cognito に接続できない場合は 503 で処理を中止します。

| API | wallet-reader | wallet-admin |
| --- | --- | --- |
| GET /auth/me | 可 | 可 |
| POST /auth/logout | 可 | 可 |
| GET /wallets、GET /wallets/:id | 可 | 可 |
| POST /wallets | 不可 | 可 |

`POST /auth/logout` はリクエスト本文を必要としません。Bearer トークンで [GlobalSignOut](https://docs.aws.amazon.com/cognito-user-identity-pools/latest/APIReference/API_GlobalSignOut.html) を呼び、同じユーザーの全端末で発行済みトークンを失効させます。GetUser と GlobalSignOut には `aws.cognito.signin.user.admin` スコープが必要です。Cookie を削除しても、失効要求が失敗した場合は発行済み JWT が有効な可能性があります。

## 移行時の失効手順

旧バージョンの認証 API を停止し、管理画面とサーバーを合わせて切り替えます。古い更新用 Cookie はログイン開始時とログアウト時に削除します。既に配布したトークンの有効期間は設定変更だけでは短縮できません。移行時に既存セッションを終了するには、管理者が対象プールとユーザーを確認し、対象者ごとに以下を実行します。同じユーザーのほかの端末も再ログインが必要です。

```bash
aws cognito-idp admin-user-global-sign-out \
  --user-pool-id "$COGNITO_USER_POOL_ID" --username "$USERNAME"
```

実行には対象プールの `cognito-idp:AdminUserGlobalSignOut` 権限が必要です。詳細は [Cognito の失効仕様](https://docs.aws.amazon.com/cognito/latest/developerguide/token-revocation.html) を参照してください。
