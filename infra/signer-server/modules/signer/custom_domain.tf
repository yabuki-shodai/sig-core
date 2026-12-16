resource "aws_api_gateway_domain_name" "custom" {
  count = try(var.custom_domain.certificate_arn, null) == null ? 0 : 1

  domain_name              = var.custom_domain.domain_name
  regional_certificate_arn = var.custom_domain.certificate_arn
  security_policy          = "TLS_1_2"

  endpoint_configuration {
    types = ["REGIONAL"]
  }
}

resource "aws_api_gateway_base_path_mapping" "root" {
  count = var.custom_domain == null ? 0 : 1

  domain_name = var.custom_domain.certificate_arn == null ? var.custom_domain.domain_name : aws_api_gateway_domain_name.custom[0].domain_name
  api_id      = local.rest_api_id
  stage_name  = aws_api_gateway_stage.signer.stage_name
}
