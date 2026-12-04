locals {
  api_base_urls = {
    api   = module.api.base_url
    admin = module.admin_api.base_url
  }

  custom_domain_dns_records = {
    api   = module.api.custom_domain_dns_record
    admin = module.admin_api.custom_domain_dns_record
  }
}

output "api_base_urls" {
  value = local.api_base_urls
}

output "health_urls" {
  value = {
    query   = "${local.api_base_urls.api}${local.endpoints.query}"
    signing = "${local.api_base_urls.api}${local.endpoints.signing}"
    admin   = "${local.api_base_urls.admin}${local.endpoints.admin}"
  }
}

output "caller_policy_arns" {
  value = { for name, policy in aws_iam_policy.invoke : name => policy.arn }
}

output "custom_domain_dns_records" {
  value = { for name in keys(var.custom_domains) : name => local.custom_domain_dns_records[name] }
}
