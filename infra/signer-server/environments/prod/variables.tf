variable "environment" {
  description = "Environment name used in resource names."
  type        = string
  default     = "prod"

  validation {
    condition     = var.environment == "prod"
    error_message = "The production root uses the prod environment."
  }
}

variable "signer_id" {
  description = "Identifier for an independent signer, for example signer-a."
  type        = string
  default     = "signer-a"

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{0,23}$", var.signer_id))
    error_message = "Use 1 to 24 lowercase letters, digits, or hyphens, starting with a letter."
  }
}

variable "lambda_zip_directory" {
  description = "Directory containing query, signing and admin Cargo Lambda build outputs."
  type        = string
  default     = null
}

variable "custom_domains" {
  description = "Optional custom DNS names and ACM certificate ARNs keyed by api or admin."
  type = map(object({
    domain_name     = string
    certificate_arn = string
  }))
  default  = {}
  nullable = false
}
