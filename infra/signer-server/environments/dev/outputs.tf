output "api_base_url" {
  description = "Base URL to configure on API clients."
  value       = module.signer.api_base_url
}

output "health_url" {
  value = module.signer.health_url
}

output "custom_domain_dns_record" {
  description = "DNS target for the configured API Gateway custom domain."
  value       = module.signer.custom_domain_dns_record
}
