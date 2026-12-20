variable "wallet_name" {
  type = string
}

variable "environment" {
  type = string
}

variable "access_token_minutes" {
  type = number

  validation {
    condition     = var.access_token_minutes >= 5 && var.access_token_minutes <= 480 && floor(var.access_token_minutes) == var.access_token_minutes
    error_message = "Access token validity must be an integer between 5 and 480 minutes."
  }
}
