# Signer Server を実行する Lambda と、その実行ロール・ログを設定する。
locals {
  lambda_zip_path = "${var.lambda_zip_directory}/signer-server/bootstrap.zip"
}

resource "aws_cloudwatch_log_group" "function" {
  name              = "/aws/lambda/${local.name_prefix}"
  retention_in_days = 14
}

data "aws_iam_policy_document" "trust" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "function" {
  name               = local.name_prefix
  assume_role_policy = data.aws_iam_policy_document.trust.json
}

data "aws_iam_policy_document" "logging" {
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.function.arn}:log-stream:*"]
  }
}

resource "aws_iam_role_policy" "logging" {
  name   = "write-function-logs"
  role   = aws_iam_role.function.name
  policy = data.aws_iam_policy_document.logging.json
}

resource "aws_lambda_function" "function" {
  function_name    = local.name_prefix
  role             = aws_iam_role.function.arn
  filename         = local.lambda_zip_path
  source_code_hash = filebase64sha256(local.lambda_zip_path)
  runtime          = "provided.al2023"
  handler          = "bootstrap"
  architectures    = ["arm64"]
  memory_size      = 128
  timeout          = 5

  environment {
    variables = {
      AWS_LAMBDA_HTTP_IGNORE_STAGE_IN_PATH = "true"
      WALLET_KMS_KEY_ID                    = aws_kms_key.wallet.arn
      WALLET_TABLE_NAME                    = aws_dynamodb_table.wallet.name
    }
  }

  depends_on = [aws_iam_role_policy.logging]
}

data "aws_iam_policy_document" "wallet" {
  statement {
    actions   = ["kms:Encrypt"]
    resources = [aws_kms_key.wallet.arn]
  }

  statement {
    actions   = ["dynamodb:PutItem"]
    resources = [aws_dynamodb_table.wallet.arn]
  }
}

resource "aws_iam_role_policy" "wallet" {
  name   = "create-wallet"
  role   = aws_iam_role.function.name
  policy = data.aws_iam_policy_document.wallet.json
}
