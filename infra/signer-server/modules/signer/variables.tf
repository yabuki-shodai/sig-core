variable "signer_name" {
  type = string

  validation {
    condition     = contains(["signer-a", "signer-b"], var.signer_name)
    error_message = "Select the signer-a or signer-b Terraform workspace before planning."
  }
}

variable "environment" {
  type = string
}

variable "artifact_directory" {
  type = string
}

variable "stage_name" {
  type    = string
  default = "prod"
}

variable "custom_domain" {
  description = "API Gateway custom domain. Supply a certificate ARN to create the domain."
  type = object({
    domain_name     = string
    certificate_arn = optional(string)
  })
  default = null
}

variable "bitcoin_network" {
  type    = string
  default = "mainnet"

  validation {
    condition     = contains(["mainnet", "testnet"], var.bitcoin_network)
    error_message = "bitcoin_network must be mainnet or testnet."
  }
}

variable "existing" {
  description = "Resources already owned by this signer, looked up without taking ownership."
  type = object({
    rest_api_name     = optional(string)
    wallet_table_name = optional(string)
    wallet_kms_key_id = optional(string)
    wallet_route_authorization = optional(map(object({
      authorization        = string
      authorizer_id        = optional(string)
      authorization_scopes = optional(set(string))
      api_key_required     = optional(bool, false)
    })), {})
  })
  default = {}

  validation {
    condition = var.existing.rest_api_name == null || (
      toset(keys(var.existing.wallet_route_authorization)) == toset(["GET", "HEAD", "ANY"]) &&
      alltrue([
        for settings in values(var.existing.wallet_route_authorization) :
        try(contains(["NONE", "AWS_IAM", "CUSTOM", "COGNITO_USER_POOLS"], settings.authorization), false)
      ])
    )
    error_message = "When reusing a REST API, declare the GET, HEAD, and ANY wallet method authorization settings explicitly."
  }
}
