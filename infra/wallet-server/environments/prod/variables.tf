variable "aws_region" {
  type    = string
  default = "ap-northeast-1"
}

variable "wallets" {
  description = "Configuration for each wallet workspace in this environment."
  type = map(object({
    access_token_minutes = optional(number, 15)
  }))
  nullable = false
}
