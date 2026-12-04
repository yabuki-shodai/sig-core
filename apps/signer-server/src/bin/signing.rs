use signer_server::routes::signing::signing_routes;

#[tokio::main]
async fn main() -> Result<(), lambda_http::Error> {
    signer_server::run(signing_routes(), "signer-signing").await
}
