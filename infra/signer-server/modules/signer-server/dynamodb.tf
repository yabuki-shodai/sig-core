# 固定キーで管理する一件のウォレット情報と暗号化済みシードを保存する。
resource "aws_dynamodb_table" "wallet" {
  name         = "${local.name_prefix}-wallet"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "pk"

  attribute {
    name = "pk"
    type = "S"
  }
}
