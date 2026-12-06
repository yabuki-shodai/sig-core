locals {
  segments      = { for path in keys(var.routes) : path => split("/", trimprefix(path, "/")) }
  root_segments = toset([for segments in values(local.segments) : segments[0]])
  child_paths   = { for path, segments in local.segments : path => segments if length(segments) == 2 }
  resource_ids = merge(
    { for segment, resource in aws_api_gateway_resource.root : "/${segment}" => resource.id },
    { for path, resource in aws_api_gateway_resource.child : path => resource.id },
  )
}

resource "aws_api_gateway_rest_api" "api" {
  name = var.name

  endpoint_configuration {
    types = ["REGIONAL"]
  }
}

resource "aws_api_gateway_resource" "root" {
  for_each = local.root_segments

  rest_api_id = aws_api_gateway_rest_api.api.id
  parent_id   = aws_api_gateway_rest_api.api.root_resource_id
  path_part   = each.value
}

resource "aws_api_gateway_resource" "child" {
  for_each = local.child_paths

  rest_api_id = aws_api_gateway_rest_api.api.id
  parent_id   = aws_api_gateway_resource.root[each.value[0]].id
  path_part   = each.value[1]
}

resource "aws_api_gateway_method" "route" {
  for_each = var.routes

  rest_api_id   = aws_api_gateway_rest_api.api.id
  resource_id   = local.resource_ids[each.key]
  http_method   = each.value.method
  authorization = "NONE"
}

resource "aws_api_gateway_integration" "route" {
  for_each = var.routes

  rest_api_id             = aws_api_gateway_rest_api.api.id
  resource_id             = aws_api_gateway_method.route[each.key].resource_id
  http_method             = aws_api_gateway_method.route[each.key].http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = each.value.invoke_arn
}

resource "aws_lambda_permission" "api" {
  for_each = var.routes

  statement_id  = "AllowApiGateway-${sha1("${var.name}/${var.stage_name}/${each.value.method}${each.key}")}"
  action        = "lambda:InvokeFunction"
  function_name = each.value.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.api.execution_arn}/${var.stage_name}/${each.value.method}${each.key}"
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
}

resource "aws_api_gateway_stage" "api" {
  rest_api_id   = aws_api_gateway_rest_api.api.id
  deployment_id = aws_api_gateway_deployment.api.id
  stage_name    = var.stage_name

  depends_on = [aws_lambda_permission.api]
}
