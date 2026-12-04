module "lambda" {
  source   = "../lambda"
  for_each = local.endpoints

  function_name = "${local.name_prefix}-${each.key}"
  zip_path      = "${var.lambda_zip_directory}/${each.key}/bootstrap.zip"
}
