variable "environment" {
  type = string
}

variable "signer_id" {
  type = string
}

variable "lambda_zip_directory" {
  type = string
}

variable "custom_domains" {
  type = map(object({
    domain_name     = string
    certificate_arn = string
  }))

  validation {
    condition     = alltrue([for name in keys(var.custom_domains) : contains(["api", "admin"], name)])
    error_message = "Custom domain keys must be api or admin."
  }

  validation {
    condition     = length(distinct([for domain in values(var.custom_domains) : lower(domain.domain_name)])) == length(var.custom_domains)
    error_message = "The primary and Admin API need distinct DNS names for root mappings."
  }
}
