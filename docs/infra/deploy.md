# Signer Server の dev デプロイ

今回の 2-of-2 構成は testnet で新しい鍵を作成する。旧環境のテーブルや KMS 鍵は取り込まず、既存データはそのまま残す。ワークスペースは `signer-a` と `signer-b` を使う。同名の既存環境がある場合は、その状態と対象を確認してから作業する。

## 1. ビルド（リポジトリのルート）

```sh
pnpm --filter signer-server... install --frozen-lockfile
pnpm --filter signer-server build
```

## 2. dev ディレクトリへ移動

```sh
cd infra/signer-server/environments/dev
export AWS_PROFILE=developer
aws sts get-caller-identity
```

認証切れの場合は `aws login`。

## 3. 入力ファイルを確認

```sh
cat terraform.tfvars
```

ファイルがなければ `vi terraform.tfvars` で作成。新規デプロイの例。

```hcl
signers = {
  signer-a = {}
  signer-b = {}
}
```

既存の `signers` 設定は維持して不足分だけ追加する。`bitcoin_network` が `testnet`（dev の既定値）であることを確認する。

## 4. Signer を選択

```sh
terraform init
terraform workspace list
```

初回は未使用の名前で作成する。再デプロイ時は `terraform workspace select signer-a` で選択する。

```sh
terraform workspace new signer-a
```

Signer A の手順 5 を終えたら、Signer B についても `signer-b` を指定して手順 4・5 を実施する。

## 5. デプロイと確認

```sh
terraform plan
```

変更内容を確認してから実行。

```sh
terraform apply
terraform output -raw invoke_url
terraform output -raw wallet_create_invoke_arn
terraform output -raw wallet_key_info_invoke_arn
```

各 Signer の初回のみ、IAM 認証付きで `POST /wallet` を実行する。409 の場合は既存データを削除せず、接続先を確認する。

各 Signer の管理者は初期化時に `GET /wallet/key-info` の ID と testnet 設定を確認する。対象の DynamoDB テーブルで同じ ID の `account_extended_public_key` と照合し、確認した値を [wallet-server の設定](../architecture/bitcoin-2-of-2.md) に反映する。wallet-server にテーブルの読み取り権限は付与しない。以前のペアが SQLite に登録済みの場合は、`WALLET_DB_PATH` に新しいファイル名を指定する。

IAM 認証なしで取得できる環境での確認。

```sh
curl -i "$(terraform output -raw invoke_url)/wallet"
```

## 署名APIの有効化

dev と prod のどちらも、各 Signer の `signing` 設定を省略すると署名専用の Lambda と `POST /wallet/sign` は作成されない。既に有効な構成から設定を削除すると、次の適用で署名経路が削除される。

1. ウォレットを登録し、wallet-server のウォレットID（`wallets.id`）と、各 Signer の `GET /wallet/key-info` の ID、アカウント拡張公開鍵を確認する。
2. 各 Signer と同じリージョンに、承認サービスの対応するトークンを SSM Parameter Store の SecureString（AWS 管理キー `aws/ssm`）として個別に用意する。A は `APPROVAL_SIGNER_A_TOKEN`、B は `APPROVAL_SIGNER_B_TOKEN` に対応する。Terraform に渡すのはパラメータの ARN だけとし、トークンの値は入力ファイル、出力、state に含めない。
3. 各ワークスペースの `signers` エントリ内に次の設定を追加する。例は Signer A 用。B では相手の ID と公開鍵を A のものに変え、B 専用のパラメータ ARN を指定する。ネットワークに一致する Esplora URL と公開鍵を使う。

```hcl
signing = {
  wallet_id                    = "<wallet-server のウォレットID>"
  peer_signer_id               = "<Signer B のキー情報ID>"
  peer_account_public_key      = "<Signer B のアカウント拡張公開鍵>"
  esplora_url                  = "https://explorer.example.com/testnet/api"
  approval_api_origin          = "https://approval.example.com"
  approval_token_parameter_arn = "arn:aws:ssm:ap-northeast-1:123456789012:parameter/dev/signer-a"
  allowed_caller_arn           = "arn:aws:iam::123456789012:role/wallet-server"
}
```

4. ビルド成果物に `wallet-sign.zip` が含まれることを確認する。手順 5 の適用後に各ワークスペースで `terraform output -raw wallet_sign_invoke_arn` を取得し、該当する呼び出し元にその ARN を対象とした `execute-api:Invoke` を許可する。呼び出しには AWS_IAM の署名を使い、Lambda でも `allowed_caller_arn` に指定した IAM ユーザーまたはパスなし IAM ロールを確認する。
5. Testnet で、A と B のそれぞれに許可済みの呼び出し元から承認済み送金案を提出する。想定した署名者の応答を確認し、権限のない呼び出し元と別ウォレットの依頼は拒否されることを確認する。

構成のローカル試験はビルド後に Terraform 1.7 以上で `infra/signer-server/modules/signer` に移動し、`terraform init -backend=false` と `terraform test` を実行する。モックプロバイダーで既定の無効状態と A・B の有効設定を検査する。

## カスタムドメインで `/wallet` を公開する場合

`terraform.tfvars` の対象 Signer にドメイン名を設定。API Gateway にドメインを新規登録する場合は、同じリージョンの ACM 証明書 ARN も指定。

```hcl
signers = {
  signer-a = {
    custom_domain = {
      domain_name = "dev-api.example.com"
      # certificate_arn = "arn:aws:acm:ap-northeast-1:123456789012:certificate/CERTIFICATE_ID"
    }
  }
}
```

## 既存 API の取り込み（該当する場合のみ）

`vi terraform.tfvars` で対象の Signer に実際の名前と認証設定を記入。

```hcl
signers = {
  signer-a = {
    stage_name = "dev"
    existing = {
      rest_api_name     = "signer-a"
      wallet_table_name = "signer-a-wallets"
      wallet_kms_key_id = "alias/signer-a-wallet"
      wallet_route_authorization = {
        GET  = { authorization = "AWS_IAM" }
        HEAD = { authorization = "AWS_IAM" }
        ANY  = { authorization = "AWS_IAM" }
      }
    }
  }
}
```

ワークスペース選択後、`terraform plan` の前に、存在する未管理のリソースだけ取り込む。下記の `API_ID`、`RESOURCE_ID`、`STAGE_NAME` は実際の値に置換。

```sh
terraform import 'module.signer.aws_api_gateway_resource.path["wallet"]' API_ID/RESOURCE_ID
terraform import 'module.signer.aws_api_gateway_method.route["wallet-create"]' API_ID/RESOURCE_ID/POST
terraform import 'module.signer.aws_api_gateway_integration.lambda["wallet-create"]' API_ID/RESOURCE_ID/POST
terraform import module.signer.aws_api_gateway_stage.signer API_ID/STAGE_NAME
```

既存の `GET`・`HEAD`・`ANY` も、対応するキー `wallet-get`・`wallet-head`・`wallet-other` で同様に取り込む。
