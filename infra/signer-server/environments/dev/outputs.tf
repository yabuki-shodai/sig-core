# 開発環境の API のベース URL と、カスタムドメインの DNS 接続先を出力する。
output "api_base_url" {
  description = "Base URL to configure on API clients."
  value       = module.signer.api_base_url
}

output "custom_domain_dns_record" {
  description = "DNS target for the configured API Gateway custom domain."
  value       = module.signer.custom_domain_dns_record
}
