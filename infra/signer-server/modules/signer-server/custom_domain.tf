# 指定されたカスタムドメインを、この環境の API Gateway ステージに紐づける。
locals {
  custom_domain = lookup(var.custom_domains, "api", null)
}

resource "aws_api_gateway_domain_name" "custom" {
  count = local.custom_domain == null ? 0 : 1

  domain_name              = local.custom_domain.domain_name
  regional_certificate_arn = local.custom_domain.certificate_arn
  security_policy          = "TLS_1_2"

  endpoint_configuration {
    types = ["REGIONAL"]
  }
}

resource "aws_api_gateway_base_path_mapping" "root" {
  count = local.custom_domain == null ? 0 : 1

  domain_name = aws_api_gateway_domain_name.custom[count.index].domain_name
  api_id      = aws_api_gateway_rest_api.api.id
  stage_name  = aws_api_gateway_stage.api.stage_name
}
