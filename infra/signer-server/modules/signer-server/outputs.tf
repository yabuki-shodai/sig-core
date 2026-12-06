output "api_base_url" {
  value = module.api.base_url
}

output "health_url" {
  value = "${module.api.base_url}${local.health_path}"
}

output "custom_domain_dns_record" {
  value = module.api.custom_domain_dns_record
}
