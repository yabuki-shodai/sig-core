#[tokio::main]
async fn main() -> Result<(), lambda_http::Error> {
    signer_server::run().await
}
