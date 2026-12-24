locals {
  wallet_reader = {
    environment = {
      WALLET_TABLE_NAME = local.wallet_table_name
    }
    permissions = [{
      Effect   = "Allow"
      Action   = ["dynamodb:GetItem"]
      Resource = local.wallet_table_arn
    }]
  }
  # 署名専用関数の設定。既存の参照・作成関数には復号を許可しない。
  wallet_signer = var.signing == null ? {} : {
    wallet-sign = {
      environment = {
        SIGNER_SLOT                  = var.signer_name == "signer-a" ? "A" : "B"
        WALLET_ID                    = var.signing.wallet_id
        PEER_SIGNER_ID               = var.signing.peer_signer_id
        PEER_ACCOUNT_PUBLIC_KEY      = var.signing.peer_account_public_key
        ESPLORA_URL                  = var.signing.esplora_url
        APPROVAL_API_ORIGIN          = var.signing.approval_api_origin
        APPROVAL_TOKEN_PARAMETER_ARN = var.signing.approval_token_parameter_arn
        ALLOWED_CALLER_ARN           = var.signing.allowed_caller_arn
        BITCOIN_NETWORK              = var.bitcoin_network
        WALLET_TABLE_NAME            = local.wallet_table_name
        WALLET_KMS_KEY_ID            = local.wallet_kms_arn
      }
      permissions = [{
        Effect   = "Allow"
        Action   = ["dynamodb:GetItem"]
        Resource = local.wallet_table_arn
        }, {
        Effect   = "Allow"
        Action   = ["kms:Decrypt"]
        Resource = local.wallet_kms_arn
        }, {
        Effect   = "Allow"
        Action   = ["ssm:GetParameter"]
        Resource = var.signing.approval_token_parameter_arn
      }]
    }
  }
  functions = merge(local.wallet_signer, {
    wallet-get      = local.wallet_reader
    wallet-key-info = local.wallet_reader
    wallet-create = {
      environment = {
        BITCOIN_NETWORK   = var.bitcoin_network
        WALLET_TABLE_NAME = local.wallet_table_name
        WALLET_KMS_KEY_ID = local.wallet_kms_arn
      }
      permissions = [{
        Effect   = "Allow"
        Action   = ["dynamodb:PutItem"]
        Resource = local.wallet_table_arn
        }, {
        Effect   = "Allow"
        Action   = ["kms:Encrypt"]
        Resource = local.wallet_kms_arn
      }]
    }
  })
}

resource "aws_cloudwatch_log_group" "lambda" {
  for_each = local.functions
  name     = "/aws/lambda/${local.signer_name}-${each.key}"
}

resource "aws_lambda_function" "signer" {
  for_each = local.functions

  function_name    = "${local.signer_name}-${each.key}"
  role             = aws_iam_role.lambda[each.key].arn
  runtime          = "nodejs24.x"
  handler          = "${each.key}.handler"
  filename         = "${var.artifact_directory}/${each.key}.zip"
  source_code_hash = filebase64sha256("${var.artifact_directory}/${each.key}.zip")
  timeout          = 15

  environment {
    variables = each.value.environment
  }

  depends_on = [aws_iam_role_policy.lambda]
}
