locals {
  route_arns = {
    for path, route in var.routes :
    path => "${aws_api_gateway_rest_api.api.execution_arn}/${var.stage_name}/${route.method}${path}"
  }
}

output "route_arns" {
  value = local.route_arns
}

output "base_url" {
  value = var.custom_domain == null ? aws_api_gateway_stage.api.invoke_url : "https://${aws_api_gateway_base_path_mapping.root[0].domain_name}"
}

output "custom_domain_dns_record" {
  value = var.custom_domain == null ? null : {
    name          = aws_api_gateway_domain_name.custom[0].domain_name
    target        = aws_api_gateway_domain_name.custom[0].regional_domain_name
    alias_zone_id = aws_api_gateway_domain_name.custom[0].regional_zone_id
  }
}
