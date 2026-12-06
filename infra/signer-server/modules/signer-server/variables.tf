# 各環境から共有モジュールに渡す入力値。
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
    condition     = alltrue([for name in keys(var.custom_domains) : name == "api"])
    error_message = "Use api for the Signer API custom domain."
  }
}
