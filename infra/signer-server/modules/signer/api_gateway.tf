locals {
  rest_api_id      = one(concat(aws_api_gateway_rest_api.signer[*].id, data.aws_api_gateway_rest_api.existing[*].id))
  rest_api_root_id = one(concat(aws_api_gateway_rest_api.signer[*].root_resource_id, data.aws_api_gateway_rest_api.existing[*].root_resource_id))
  rest_api_arn     = one(concat(aws_api_gateway_rest_api.signer[*].execution_arn, data.aws_api_gateway_rest_api.existing[*].execution_arn))

  paths = toset(["wallet"])
  routes = merge({
    wallet-key-info = { path = "wallet/key-info", method = "GET", function = "wallet-key-info" }
    wallet-get      = { path = "wallet", method = "GET", function = "wallet-get" }
    wallet-head     = { path = "wallet", method = "HEAD", function = "wallet-get" }
    wallet-create   = { path = "wallet", method = "POST", function = "wallet-create" }
    wallet-other    = { path = "wallet", method = "ANY", function = "wallet-get" }
    }, var.signing == null ? {} : {
    wallet-sign = { path = "wallet/sign", method = "POST", function = "wallet-sign" }
  })
  iam_auth = {
    authorization        = "AWS_IAM"
    authorizer_id        = null
    authorization_scopes = null
    api_key_required     = false
  }
  route_authorization = {
    for key, route in local.routes : key => (
      contains(["wallet-key-info", "wallet-create", "wallet-sign"], key) ? local.iam_auth : lookup(var.existing.wallet_route_authorization, route.method, null)
    )
  }
}

resource "aws_api_gateway_rest_api" "signer" {
  count = var.existing.rest_api_name == null ? 1 : 0
  name  = local.signer_name

  endpoint_configuration {
    types = ["REGIONAL"]
  }
}

data "aws_api_gateway_rest_api" "existing" {
  count = var.existing.rest_api_name == null ? 0 : 1
  name  = var.existing.rest_api_name
}

resource "aws_api_gateway_resource" "path" {
  for_each = local.paths

  rest_api_id = local.rest_api_id
  parent_id   = local.rest_api_root_id
  path_part   = each.key
}

resource "aws_api_gateway_resource" "key_info" {
  rest_api_id = local.rest_api_id
  parent_id   = aws_api_gateway_resource.path["wallet"].id
  path_part   = "key-info"
}

resource "aws_api_gateway_resource" "sign" {
  count = var.signing == null ? 0 : 1

  rest_api_id = local.rest_api_id
  parent_id   = aws_api_gateway_resource.path["wallet"].id
  path_part   = "sign"
}

resource "aws_api_gateway_method" "route" {
  for_each = local.routes

  rest_api_id = local.rest_api_id
  resource_id = {
    "wallet"          = aws_api_gateway_resource.path["wallet"].id
    "wallet/key-info" = aws_api_gateway_resource.key_info.id
    "wallet/sign"     = one(aws_api_gateway_resource.sign[*].id)
  }[each.value.path]
  http_method          = each.value.method
  authorization        = try(local.route_authorization[each.key].authorization, "NONE")
  authorizer_id        = try(local.route_authorization[each.key].authorizer_id, null)
  authorization_scopes = try(local.route_authorization[each.key].authorization_scopes, null)
  api_key_required     = try(local.route_authorization[each.key].api_key_required, false)
}

resource "aws_api_gateway_integration" "lambda" {
  for_each = local.routes

  rest_api_id             = local.rest_api_id
  resource_id             = aws_api_gateway_method.route[each.key].resource_id
  http_method             = aws_api_gateway_method.route[each.key].http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.signer[each.value.function].invoke_arn
}

resource "aws_lambda_permission" "api_gateway" {
  for_each = local.routes

  statement_id  = "AllowApiGateway-${each.key}"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.signer[each.value.function].function_name
  principal     = "apigateway.amazonaws.com"
  source_arn = format("%s/%s/%s/%s",
    local.rest_api_arn,
    var.stage_name,
    each.value.method == "ANY" ? "*" : each.value.method,
    each.value.path,
  )
}

resource "aws_api_gateway_deployment" "signer" {
  rest_api_id = local.rest_api_id

  triggers = {
    routes = sha1(jsonencode({
      definition   = local.routes
      methods      = aws_api_gateway_method.route
      integrations = aws_api_gateway_integration.lambda
    }))
  }

  lifecycle {
    create_before_destroy = true
  }

  depends_on = [aws_lambda_permission.api_gateway]
}

resource "aws_api_gateway_stage" "signer" {
  rest_api_id   = local.rest_api_id
  deployment_id = aws_api_gateway_deployment.signer.id
  stage_name    = var.stage_name
}
