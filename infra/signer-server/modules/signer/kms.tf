locals {
  wallet_kms_arn = one(concat(aws_kms_key.wallet[*].arn, data.aws_kms_key.existing[*].arn))
}

resource "aws_kms_key" "wallet" {
  count       = var.existing.wallet_kms_key_id == null ? 1 : 0
  description = "${local.signer_name} wallet seed encryption"
}

data "aws_kms_key" "existing" {
  count  = var.existing.wallet_kms_key_id == null ? 0 : 1
  key_id = var.existing.wallet_kms_key_id
}
