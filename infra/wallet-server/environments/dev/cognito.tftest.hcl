mock_provider "aws" {}

run "dev_login" {
  command = plan

  module {
    source = "../../modules/wallet"
  }

  variables {
    wallet_name          = "wallet"
    environment          = "dev"
    access_token_minutes = 15
  }

  assert {
    condition = (
      aws_cognito_user_pool.wallet.name == "sigcore-wallet-dev" &&
      aws_cognito_user_pool_client.server.name == "wallet-server-dev" &&
      aws_cognito_user_pool_client.server.access_token_validity == 15
    )
    error_message = "The dev pool and client must keep their original names and access token lifetime."
  }

  assert {
    condition = (
      aws_cognito_user_pool.wallet.admin_create_user_config[0].allow_admin_create_user_only &&
      aws_cognito_user_pool.wallet.mfa_configuration == "ON" &&
      aws_cognito_user_pool.wallet.software_token_mfa_configuration[0].enabled
    )
    error_message = "Only invited users with TOTP should be able to sign in."
  }

  assert {
    condition = (
      aws_cognito_user_pool_client.server.generate_secret &&
      toset(aws_cognito_user_pool_client.server.explicit_auth_flows) == toset(["ALLOW_USER_PASSWORD_AUTH"]) &&
      aws_cognito_user_pool_client.server.enable_token_revocation
    )
    error_message = "wallet-server requires password login only, a client secret and token revocation."
  }

  assert {
    condition     = toset(keys(aws_cognito_user_group.role)) == toset(["wallet-admin", "wallet-reader"])
    error_message = "The Cognito groups must match the wallet-server roles."
  }
}

run "dev_environment" {
  command = plan

  variables {
    wallets = { default = {} }
  }
}
