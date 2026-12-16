output "invoke_url" {
  value = aws_api_gateway_stage.signer.invoke_url
}

output "wallet_create_invoke_arn" {
  value = "${local.rest_api_arn}/${var.stage_name}/POST/wallet"
}
