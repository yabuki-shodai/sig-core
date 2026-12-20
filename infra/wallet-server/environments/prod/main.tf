terraform {
  required_version = ">= 1.5"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

locals {
  wallet = var.wallets[terraform.workspace]
}

module "wallet" {
  source = "../../modules/wallet"

  wallet_name          = terraform.workspace
  environment          = "prod"
  access_token_minutes = local.wallet.access_token_minutes
}

output "user_pool_id" {
  value = module.wallet.user_pool_id
}

output "client_id" {
  value = module.wallet.client_id
}

output "client_secret" {
  value     = module.wallet.client_secret
  sensitive = true
}
