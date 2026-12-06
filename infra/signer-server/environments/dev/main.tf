# 共有モジュールで開発環境の Signer Server を構成する。
module "signer" {
  source = "../../modules/signer-server"

  environment          = var.environment
  signer_id            = var.signer_id
  lambda_zip_directory = var.lambda_zip_directory == null ? abspath("${path.root}/../../../../target/lambda") : abspath(var.lambda_zip_directory)
  custom_domains       = var.custom_domains
}
