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
  signer = var.signers[terraform.workspace]
}

module "signer" {
  source = "../../modules/signer"

  signer_name        = terraform.workspace
  environment        = "prod"
  stage_name         = coalesce(local.signer.stage_name, "prod")
  custom_domain      = local.signer.custom_domain
  signing            = local.signer.signing
  bitcoin_network    = var.bitcoin_network
  existing           = local.signer.existing
  artifact_directory = "${path.root}/../../../../apps/signer-server/dist/lambda"
}

output "invoke_url" {
  value = module.signer.invoke_url
}

output "custom_domain_dns_record" {
  value = module.signer.custom_domain_dns_record
}

output "wallet_create_invoke_arn" {
  value = module.signer.wallet_create_invoke_arn
}

output "wallet_key_info_invoke_arn" {
  value = module.signer.wallet_key_info_invoke_arn
}

output "wallet_sign_invoke_arn" {
  value = module.signer.wallet_sign_invoke_arn
}
