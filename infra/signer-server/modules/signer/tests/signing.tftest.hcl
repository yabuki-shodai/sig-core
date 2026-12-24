mock_provider "aws" {}

variables {
  signer_name        = "signer-a"
  environment        = "dev"
  stage_name         = "dev"
  bitcoin_network    = "testnet"
  artifact_directory = "../../../../apps/signer-server/dist/lambda"
}

run "disabled" {
  command = plan
  assert {
    condition = (
      !contains(keys(aws_lambda_function.signer), "wallet-sign") &&
      !contains(keys(aws_api_gateway_method.route), "wallet-sign") &&
      aws_api_gateway_method.route["wallet-key-info"].authorization == "AWS_IAM" &&
      output.wallet_sign_invoke_arn == null
    )
    error_message = "既定では署名経路を公開せず、既存の鍵情報取得を維持します。"
  }
}

run "signer_a" {
  command = plan
  variables {
    signing = {
      wallet_id                    = "wallet"
      peer_signer_id               = "signer-b"
      peer_account_public_key      = "tpubTestKey"
      esplora_url                  = "https://explorer.example.test/api"
      approval_api_origin          = "https://approval.example.test"
      approval_token_parameter_arn = "arn:aws:ssm:ap-northeast-1:123456789012:parameter/dev/signer-a"
      allowed_caller_arn           = "arn:aws:iam::123456789012:role/wallet"
    }
  }
  assert {
    condition = (
      aws_lambda_function.signer["wallet-sign"].environment[0].variables.SIGNER_SLOT == "A" &&
      aws_api_gateway_method.route["wallet-sign"].authorization == "AWS_IAM" &&
      aws_api_gateway_method.route["wallet-sign"].http_method == "POST" &&
      local.wallet_signer["wallet-sign"].permissions[2].Resource == var.signing.approval_token_parameter_arn &&
      !contains(keys(local.wallet_reader.environment), "APPROVAL_TOKEN_PARAMETER_ARN")
    )
    error_message = "署名はIAM認証と専用のSSMパラメータを使います。"
  }
}

run "signer_b" {
  command = plan
  variables {
    signer_name = "signer-b"
    signing = {
      wallet_id                    = "wallet"
      peer_signer_id               = "signer-a"
      peer_account_public_key      = "tpubTestKey"
      esplora_url                  = "https://explorer.example.test/api"
      approval_api_origin          = "https://approval.example.test"
      approval_token_parameter_arn = "arn:aws:ssm:ap-northeast-1:123456789012:parameter/dev/signer-b"
      allowed_caller_arn           = "arn:aws:iam::123456789012:user/wallet"
    }
  }
  assert {
    condition = (
      aws_lambda_function.signer["wallet-sign"].environment[0].variables.SIGNER_SLOT == "B" &&
      aws_lambda_function.signer["wallet-sign"].environment[0].variables.PEER_SIGNER_ID == "signer-a"
    )
    error_message = "Signer B は相手に A を指定します。"
  }
}
