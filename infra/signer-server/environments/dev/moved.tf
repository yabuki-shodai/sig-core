# Preserve resources provisioned before the shared Signer Server module was introduced.
moved {
  from = module.lambda
  to   = module.signer.module.lambda
}

moved {
  from = module.api
  to   = module.signer.module.api
}

moved {
  from = module.admin_api
  to   = module.signer.module.admin_api
}

moved {
  from = aws_iam_policy.invoke
  to   = module.signer.aws_iam_policy.invoke
}
