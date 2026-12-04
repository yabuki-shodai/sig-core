locals {
  name_prefix = "sigcore-${var.environment}-${var.signer_id}"

  endpoints = {
    query   = "/health"
    signing = "/signing/health"
    admin   = "/admin/health"
  }

  routes = {
    for name, path in local.endpoints : name => {
      method        = "GET"
      function_name = module.lambda[name].function_name
      invoke_arn    = module.lambda[name].invoke_arn
    }
  }
}
