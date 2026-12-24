output "invoke_url" {
  value = var.custom_domain == null ? aws_api_gateway_stage.signer.invoke_url : "https://${aws_api_gateway_base_path_mapping.root[0].domain_name}"
}

output "custom_domain_dns_record" {
  value = one([
    for domain in aws_api_gateway_domain_name.custom : {
      name          = domain.domain_name
      target        = domain.regional_domain_name
      alias_zone_id = domain.regional_zone_id
    }
  ])
}

output "wallet_create_invoke_arn" {
  value = "${local.rest_api_arn}/${var.stage_name}/POST/wallet"
}

output "wallet_key_info_invoke_arn" {
  value = "${local.rest_api_arn}/${var.stage_name}/GET/wallet/key-info"
}

output "wallet_sign_invoke_arn" {
  value = var.signing == null ? null : "${local.rest_api_arn}/${var.stage_name}/POST/wallet/sign"
}
