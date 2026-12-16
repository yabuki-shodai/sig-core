variable "aws_region" {
  type    = string
  default = "ap-northeast-1"
}

variable "bitcoin_network" {
  type    = string
  default = "testnet"
}

variable "signers" {
  description = "Configuration for each signer workspace in this environment."
  type = map(object({
    stage_name = optional(string)
    custom_domain = optional(object({
      domain_name     = string
      certificate_arn = optional(string)
    }))
    existing = optional(object({
      rest_api_name     = optional(string)
      wallet_table_name = optional(string)
      wallet_kms_key_id = optional(string)
      wallet_route_authorization = optional(map(object({
        authorization        = string
        authorizer_id        = optional(string)
        authorization_scopes = optional(set(string))
        api_key_required     = optional(bool, false)
      })), {})
    }), {})
  }))
  nullable = false
}
