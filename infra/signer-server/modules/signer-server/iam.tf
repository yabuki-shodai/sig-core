locals {
  caller_route_arns = {
    query   = module.api.route_arns[local.endpoints.query]
    signing = module.api.route_arns[local.endpoints.signing]
    admin   = module.admin_api.route_arns[local.endpoints.admin]
  }
}

resource "aws_iam_policy" "invoke" {
  for_each = local.endpoints

  name = "${local.name_prefix}-invoke-${each.key}"
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "execute-api:Invoke"
      Resource = local.caller_route_arns[each.key]
    }]
  })
}
