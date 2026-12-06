# 本番環境で使う Terraform と AWS プロバイダーの設定。
terraform {
  required_version = ">= 1.10, < 2.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = ">= 6.23.0, < 7.0.0"
    }
  }
}

provider "aws" {
  region = "ap-northeast-1"

  default_tags {
    tags = {
      Project   = "SigCore"
      Signer    = var.signer_id
      ManagedBy = "Terraform"
    }
  }
}
