output "user_pool_id" {
  value = aws_cognito_user_pool.wallet.id
}

output "client_id" {
  value = aws_cognito_user_pool_client.server.id
}

output "client_secret" {
  value     = aws_cognito_user_pool_client.server.client_secret
  sensitive = true
}
