use signer_server::routes::admin::admin_routes;

#[tokio::main]
async fn main() -> Result<(), lambda_http::Error> {
    signer_server::run(admin_routes(), "signer-admin").await
}
