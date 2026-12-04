use signer_server::routes::query::query_routes;

#[tokio::main]
async fn main() -> Result<(), lambda_http::Error> {
    signer_server::run(query_routes(), "signer-query").await
}
