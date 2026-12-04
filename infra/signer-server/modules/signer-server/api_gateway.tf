module "api" {
  source = "../api-gateway"

  name          = local.name_prefix
  stage_name    = var.environment
  custom_domain = lookup(var.custom_domains, "api", null)
  routes = {
    (local.endpoints.query)   = local.routes.query
    (local.endpoints.signing) = local.routes.signing
  }
}

module "admin_api" {
  source = "../api-gateway"

  name          = "${local.name_prefix}-admin"
  stage_name    = var.environment
  custom_domain = lookup(var.custom_domains, "admin", null)
  routes = {
    (local.endpoints.admin) = local.routes.admin
  }
}
