# ヘルスチェックとウォレット作成のリクエストを Lambda に渡す。
locals {
  api_routes = {
    "/health" = "GET"
    "/wallet" = "POST"
  }

  api_base_url = local.custom_domain == null ? aws_api_gateway_stage.api.invoke_url : "https://${aws_api_gateway_base_path_mapping.root[0].domain_name}"
}

resource "aws_api_gateway_rest_api" "api" {
  name = local.name_prefix

  endpoint_configuration {
    types = ["REGIONAL"]
  }
}

resource "aws_api_gateway_resource" "root" {
  for_each = toset([for path in keys(local.api_routes) : trimprefix(path, "/")])

  rest_api_id = aws_api_gateway_rest_api.api.id
  parent_id   = aws_api_gateway_rest_api.api.root_resource_id
  path_part   = each.value
}

resource "aws_api_gateway_method" "route" {
  for_each = local.api_routes

  rest_api_id   = aws_api_gateway_rest_api.api.id
  resource_id   = aws_api_gateway_resource.root[trimprefix(each.key, "/")].id
  http_method   = each.value
  authorization = "NONE"
}

resource "aws_api_gateway_integration" "route" {
  for_each = local.api_routes

  rest_api_id             = aws_api_gateway_rest_api.api.id
  resource_id             = aws_api_gateway_method.route[each.key].resource_id
  http_method             = aws_api_gateway_method.route[each.key].http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.function.invoke_arn
}

resource "aws_lambda_permission" "api" {
  for_each = local.api_routes

  statement_id  = "AllowApiGateway-${sha1("${local.name_prefix}/${var.environment}/${each.value}${each.key}")}"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.function.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.api.execution_arn}/${var.environment}/${each.value}${each.key}"
}

resource "aws_api_gateway_gateway_response" "error" {
  for_each = {
    DEFAULT_4XX = "Request rejected"
    DEFAULT_5XX = "Service error"
  }

  rest_api_id   = aws_api_gateway_rest_api.api.id
  response_type = each.key
  response_templates = {
    "application/json" = jsonencode({ message = each.value })
  }
}

resource "aws_api_gateway_deployment" "api" {
  rest_api_id = aws_api_gateway_rest_api.api.id
  triggers = {
    redeployment = sha1(jsonencode({
      methods           = aws_api_gateway_method.route
      integrations      = aws_api_gateway_integration.route
      gateway_responses = aws_api_gateway_gateway_response.error
    }))
  }

  lifecycle {
    create_before_destroy = true
  }

  depends_on = [aws_iam_role_policy.wallet]
}

resource "aws_api_gateway_stage" "api" {
  rest_api_id   = aws_api_gateway_rest_api.api.id
  deployment_id = aws_api_gateway_deployment.api.id
  stage_name    = var.environment

  depends_on = [aws_lambda_permission.api]
}
