# Signer Server の dev デプロイ

## 1. ビルド（リポジトリのルート）

```sh
pnpm install --filter signer-server --frozen-lockfile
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

既存 API を使う場合は「既存 API の取り込み」を参照。

## 4. Signer を選択

```sh
terraform init
terraform workspace select signer-a
```

初回でワークスペースがなければ次を実行。

```sh
terraform workspace new signer-a
```

Signer B は `signer-b` を指定。

## 5. デプロイと確認

```sh
terraform plan
```

変更内容を確認してから実行。

```sh
terraform apply
terraform output -raw invoke_url
terraform output -raw wallet_create_invoke_arn
```

IAM 認証なしで取得できる環境での確認。

```sh
curl -i "$(terraform output -raw invoke_url)/wallet"
```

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
