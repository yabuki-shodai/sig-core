module "api" {
  source = "../api-gateway"

  name          = local.name_prefix
  stage_name    = var.environment
  custom_domain = lookup(var.custom_domains, "api", null)
  routes = {
    (local.health_path) = {
      method        = "GET"
      function_name = module.lambda.function_name
      invoke_arn    = module.lambda.invoke_arn
    }
  }
}
