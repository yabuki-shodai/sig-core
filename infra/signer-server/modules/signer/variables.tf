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

variable "signing" {
  description = "署名APIを有効にする場合だけ指定する。承認用トークンはSSMのARNだけを渡す。"
  type = object({
    wallet_id                    = string
    peer_signer_id               = string
    peer_account_public_key      = string
    esplora_url                  = string
    approval_api_origin          = string
    approval_token_parameter_arn = string
    allowed_caller_arn           = string
  })
  default = null

  validation {
    condition = var.signing == null ? true : (
      can(regex("^arn:aws:iam::[0-9]{12}:(role/[A-Za-z0-9+=,.@_-]+|user/[A-Za-z0-9+=,.@_/-]+)$", var.signing.allowed_caller_arn)) &&
      can(regex("^arn:aws:ssm:[a-z0-9-]+:[0-9]{12}:parameter/[A-Za-z0-9_./-]+$", var.signing.approval_token_parameter_arn)) &&
      can(regex("^https://[a-zA-Z0-9.-]+(:[0-9]+)?/?$", var.signing.approval_api_origin)) &&
      can(regex("^https://[a-zA-Z0-9.-]+(:[0-9]+)?(/[a-zA-Z0-9._/-]*)?$", var.signing.esplora_url)) &&
      can(regex("^[tx]pub[1-9A-HJ-NP-Za-km-z]+$", var.signing.peer_account_public_key)) &&
      try(trimspace(var.signing.wallet_id) != "" && trimspace(var.signing.peer_signer_id) != "", false)
    )
    error_message = "署名にはウォレットID、相手のSigner ID、相手のアカウント公開鍵、HTTPS接続先、SSMパラメータARN、許可するIAMユーザーまたはパスなしロールのARNを指定してください。"
  }
}
