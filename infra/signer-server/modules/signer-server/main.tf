locals {
  name_prefix = "sigcore-${var.environment}-${var.signer_id}"
  health_path = "/health"
}
