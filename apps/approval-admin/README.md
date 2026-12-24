# 送金承認画面

## ログイン設定

1. wallet-server と同じ Cognito ユーザープールに、シークレットなしの公開アプリクライアントを用意する。マネージドログイン、認可コードフロー、`openid` スコープを有効にし、対象者を `approver` グループに追加する。
2. コールバックURLは `APPROVAL_ADMIN_ORIGIN` に `/callback` を、サインアウトURLは `/` を連結した値に固定する。approval-server の `COGNITO_CLIENT_ID` にも同じクライアントIDを設定する。
3. 以下の例を参考にこのディレクトリの `.env.local` に設定する。URLにはパスや認証情報を含めない。HTTP はローカルの画面とAPIだけに使用できる。

```dotenv
COGNITO_ORIGIN=https://example.auth.ap-northeast-1.amazoncognito.com
COGNITO_CLIENT_ID=example
APPROVAL_ADMIN_ORIGIN=http://localhost:3100
APPROVAL_API_ORIGIN=http://localhost:3101
```

4. approval-server を指定ポートで起動し、リポジトリのルートで `pnpm --filter approval-admin dev -p 3100` を実行する。

ログイン時は10分間有効な state と PKCE の検証値を HttpOnly Cookie に保管する。アクセストークンを承認APIの `GET /session` で検証してから HttpOnly Cookie に設定し、画面を開くたびに照合する。トークンの自動更新は行わない。ログアウト時はCookieを削除し、Cognito のログアウト画面へ遷移する。

## 検証

Node.js 24 で `pnpm --filter approval-admin test` を実行する。ローカルの Next.js と模擬承認APIを使うため、開発サーバーを停止して実施する。実環境ではログイン後に承認者名を確認し、ログアウト後と期限切れ後にブラウザの「戻る」でも承認画面が再表示されないことを確認する。
