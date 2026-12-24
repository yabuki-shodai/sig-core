# SigCore ウォレット管理画面

Bitcoin Mainnet と Testnet に対応したローカル開発用の管理画面です。外部には公開しないでください。

## ネットワーク設定

`apps/wallet-admin/.env` と `apps/wallet-server/.env` の `BITCOIN_NETWORK` に `testnet`（既定）または `mainnet` の同じ値を指定し、両方のサービスを再起動してください。再ビルドは不要です。ほかの値は設定エラーになります。

この設定は管理画面のネットワーク表示とウォレット応答の照合に使用します。接続先は `WALLET_SERVER_URL` で指定します。応答のネットワークまたは受取アドレスの形式が設定に合わない場合は、アドレスと QR コードを表示しません。

wallet-server の設定は次のとおりです。両方の Signer の URL と ID も対象ネットワークのものに合わせます。ネットワークを変更しても、既存の鍵やウォレットは変換されません。DB は別々のファイルを指定してください。

| 設定 | Mainnet | Testnet |
| --- | --- | --- |
| `BITCOIN_NETWORK` | `mainnet` | `testnet` |
| Signer のアカウント拡張公開鍵 | `SIGNER_A_XPUB`、`SIGNER_B_XPUB` | `SIGNER_A_TPUB`、`SIGNER_B_TPUB` |
| DB パス（既定値） | `MAINNET_WALLET_DB_PATH`（`wallet-mainnet.sqlite`） | `WALLET_DB_PATH`（`wallet.sqlite`） |
| 照会先 | `MAINNET_ESPLORA_URL` | `TESTNET_ESPLORA_URL` |

## 起動手順

1. [Cognito の設定](../wallet-server/COGNITO.md)と[ウォレットの起動手順](../../docs/architecture/bitcoin-2-of-2.md)に従い、wallet-server を起動します。
2. このディレクトリに `.env` がない場合のみ、`.env.example` を `.env` にコピーします。`WALLET_SERVER_URL` に wallet-server の URL を設定します。ローカルでは `http://127.0.0.1:3000` を使用します。`WALLET_SERVER_API_KEY` は wallet-server と同じ値にします。
3. リポジトリのルートで実行します。

   ```sh
   pnpm install --filter wallet-admin --frozen-lockfile
   pnpm --filter wallet-admin dev --hostname 127.0.0.1 --port 3001
   ```

4. [ログイン画面](http://127.0.0.1:3001/login) で Cognito のユーザー名とパスワードを入力します。初回は `/new-password` で仮パスワードを変更し、`/mfa` で認証アプリに QR コードを登録して6桁のコードを入力します。認証が完了すると `/wallets` に移動します。

閲覧者はウォレットの確認と受取アドレスのコピーができます。管理者は未登録の場合にウォレットを登録できます。受取用の QR コードには最初の受取アドレスだけを表示します。残高・UTXO・入出金履歴には発行済みのお釣りアドレスも含みます。UTXO の「アドレス種別」で受取（0/0）とお釣り（1/番号）を区別できます。

認証後はアクセストークンだけを HttpOnly・SameSite=Strict の Cookie に保存します。本番ビルドでは Secure Cookie を使用するため HTTPS が必要です。Cookie は JWT の有効期限に失効し、操作や再読み込みで延長されません。期限が切れたらパスワードと認証アプリのコードで再ログインしてください。

ログアウト時は Cookie を削除し、Cognito に同じユーザーの全端末のサインアウトを要求します。通信障害などで失効要求が失敗した場合、発行済みのトークンは期限まで有効な可能性があります。[移行時の失効手順](../wallet-server/COGNITO.md#移行時の失効手順)も参照してください。

## 残高照会と入金検知

`apps/wallet-server/.env` に対象ネットワークの [Esplora API](https://github.com/Blockstream/esplora/blob/master/API.md) を設定して wallet-server を再起動します。照会先のネットワークは自動判定しません。Testnet では送金元と同じチェーンの照会先を選んでください。Testnet3 と Testnet4 はアドレス表記だけでは区別できません。

```dotenv
MAINNET_ESPLORA_URL=https://blockstream.info/api
TESTNET_ESPLORA_URL=https://blockstream.info/testnet/api
```

公開 API を使うと照会先に受取アドレス、発行済みのお釣りアドレス、照会時刻が伝わります。未設定では外部に問い合わせず、残高欄に取得エラーを表示します。自前の Esplora も指定できます。

「ウォレット」と「トランザクション」の最新ページは、表示中に60秒ごと、またタブに戻ったときに更新します。画面を閉じている間の常駐監視や通知はありません。未承認の増減には出金も含まれ、合計は未承認分を含む UTXO の総額です。承認数はブロックに取り込まれた時点で1になります。履歴は取引ごとにウォレット全体の純増減を表示します。お釣りは新しい入金として数えません。未承認取引の表示件数は照会先の上限に従います。

## 送金申請

「資産管理」→「送金申請」で、管理者は登録済みウォレットからの送金を申請できます。閲覧者は一覧のみ確認できます。送金額は BTC で小数点以下8桁まで、手数料率は sat/vB で1以上の整数を入力します。送金先は選択中のネットワークの P2PKH、P2SH、SegWit v0、Taproot に対応しています。

「申請済み」は申請内容が保存された状態です。残高の確認・確保、手数料総額の計算、承認、署名、送金は行いません。通信エラーで登録結果が分からないときは、再申請の前に一覧を再読み込みしてください。
