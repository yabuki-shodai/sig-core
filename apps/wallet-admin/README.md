# SigCore ウォレット管理画面

Bitcoin testnet の固定ペア A・B を登録し、最初の受取アドレスを確認するローカル開発用の画面です。外部には公開しないでください。

1. [ウォレットの起動手順](../../docs/architecture/bitcoin-2-of-2.md) に従い、wallet-server をポート 3000 で起動します。
2. このディレクトリに `.env.local` を作成します。トークンは wallet-server と同じ値を使い、画面用には別のランダムな英数字のパスワードを用意します。

   ```dotenv
   WALLET_SERVER_URL=http://127.0.0.1:3000
   WALLET_READ_TOKEN=
   WALLET_ADMIN_TOKEN=
   WALLET_UI_PASSWORD=
   ```

3. リポジトリのルートで次のコマンドを実行します。

   ```sh
   pnpm install --filter wallet-admin --frozen-lockfile
   pnpm --filter wallet-admin dev --hostname 127.0.0.1 --port 3001
   ```

4. [管理画面](http://127.0.0.1:3001) を開き、Basic 認証でユーザー名 `admin` と画面用パスワードを入力します。ログインした利用者は登録と閲覧の両方ができます。

登録時は管理用トークンで `POST /wallets`、再読み込み時は閲覧用トークンで `GET /wallets` を呼び出します。QR コードはブラウザ内で生成します。登録後は同じアドレスが表示されます。入金や残高の照会には対応していません。
