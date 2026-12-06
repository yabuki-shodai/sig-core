# 呼び出しに使う API のベース URL と、DNS 設定に使う接続先を返す。
output "api_base_url" {
  value = local.api_base_url
}

output "custom_domain_dns_record" {
  value = local.custom_domain == null ? null : {
    name          = aws_api_gateway_domain_name.custom[0].domain_name
    target        = aws_api_gateway_domain_name.custom[0].regional_domain_name
    alias_zone_id = aws_api_gateway_domain_name.custom[0].regional_zone_id
  }
}
