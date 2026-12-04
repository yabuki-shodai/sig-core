output "api_base_urls" {
  description = "Base URLs to configure on API clients."
  value       = module.signer.api_base_urls
}

output "health_urls" {
  value = module.signer.health_urls
}

output "caller_policy_arns" {
  description = "Attach each policy to the corresponding caller role."
  value       = module.signer.caller_policy_arns
}

output "custom_domain_dns_records" {
  description = "DNS targets for configured API Gateway custom domains."
  value       = module.signer.custom_domain_dns_records
}
