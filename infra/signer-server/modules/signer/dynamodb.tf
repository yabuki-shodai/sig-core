locals {
  wallet_table_name = one(concat(aws_dynamodb_table.wallet[*].name, data.aws_dynamodb_table.existing[*].name))
  wallet_table_arn  = one(concat(aws_dynamodb_table.wallet[*].arn, data.aws_dynamodb_table.existing[*].arn))
}

resource "aws_dynamodb_table" "wallet" {
  count = var.existing.wallet_table_name == null ? 1 : 0

  name         = "${local.signer_name}-wallets"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "pk"

  attribute {
    name = "pk"
    type = "S"
  }
}

data "aws_dynamodb_table" "existing" {
  count = var.existing.wallet_table_name == null ? 0 : 1
  name  = var.existing.wallet_table_name
}
