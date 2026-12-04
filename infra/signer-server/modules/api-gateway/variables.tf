variable "name" {
  type = string
}

variable "stage_name" {
  type = string
}

variable "custom_domain" {
  type = object({
    domain_name     = string
    certificate_arn = string
  })
  default = null
}

variable "routes" {
  type = map(object({
    method        = string
    function_name = string
    invoke_arn    = string
  }))

  validation {
    condition = alltrue([
      for path in keys(var.routes) : can(regex("^/[a-z0-9-]+(/[a-z0-9-]+)?$", path))
    ])
    error_message = "Routes must have one or two literal path segments."
  }
}
