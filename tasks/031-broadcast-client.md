# 031 Bitcoinネットワークへの送信処理を作る

[タスク一覧](README.md) · 前提タスク　[029](029-finalize-transaction.md)

## 対象

- [`apps/wallet-server/src/clients/esplora-client.ts`](<../apps/wallet-server/src/clients/esplora-client.ts>)

## 作業内容

- 設定されたネットワークの送信先に確定済み取引を送る処理を実装する。
- 返却されたtxid、明示的な拒否、タイムアウトを区別する。

## 完了条件

- [ ] テスト用の送信先で取引の送信内容と返却txidを確認できる。
- [ ] ネットワーク不一致や送信先未設定で取引を送らない。
