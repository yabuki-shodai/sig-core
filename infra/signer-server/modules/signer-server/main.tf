# 環境と署名サーバーの識別子を組み合わせて、リソース名を分ける。
locals {
  name_prefix = "sigcore-${var.environment}-${var.signer_id}"
}
