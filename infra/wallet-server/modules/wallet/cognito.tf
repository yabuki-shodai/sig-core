resource "aws_cognito_user_pool" "wallet" {
  name = "sigcore-${local.wallet_name}"

  admin_create_user_config {
    allow_admin_create_user_only = true
  }

  account_recovery_setting {
    recovery_mechanism {
      name     = "admin_only"
      priority = 1
    }
  }

  username_configuration {
    case_sensitive = false
  }

  password_policy {
    minimum_length                   = 12
    require_lowercase                = true
    require_uppercase                = true
    require_numbers                  = true
    require_symbols                  = true
    temporary_password_validity_days = 7
  }

  mfa_configuration = "ON"
  software_token_mfa_configuration {
    enabled = true
  }
}

resource "aws_cognito_user_pool_client" "server" {
  name         = "${var.wallet_name}-server-${var.environment}"
  user_pool_id = aws_cognito_user_pool.wallet.id

  generate_secret               = true
  prevent_user_existence_errors = "ENABLED"
  enable_token_revocation       = true
  explicit_auth_flows           = ["ALLOW_USER_PASSWORD_AUTH"]
  auth_session_validity         = 15

  access_token_validity = var.access_token_minutes
  id_token_validity     = 15

  # Cognito issues these unconditionally. Avoid the 30-day default and any reuse grace period.
  refresh_token_validity = max(60, var.access_token_minutes)
  refresh_token_rotation {
    feature = "ENABLED"
  }
  token_validity_units {
    access_token  = "minutes"
    id_token      = "minutes"
    refresh_token = "minutes"
  }
}

resource "aws_cognito_user_group" "role" {
  for_each     = toset(["wallet-admin", "wallet-reader"])
  name         = each.key
  user_pool_id = aws_cognito_user_pool.wallet.id
}
