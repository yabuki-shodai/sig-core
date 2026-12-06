# Lambda に ARN を渡し、ウォレットのシード暗号化に使う。
resource "aws_kms_key" "wallet" {
  description = "Encrypts wallet seeds for ${local.name_prefix}."
}
