module "lambda" {
  source = "../lambda"

  function_name = local.name_prefix
  zip_path      = "${var.lambda_zip_directory}/signer-server/bootstrap.zip"
}
