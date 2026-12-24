# 007 複数申請によるUTXOの二重使用を防ぐ

[タスク一覧](README.md) · 前提タスク　[002](002-transfer-storage.md)、[006](006-coin-selection.md)

## 対象

- [`apps/wallet-server/src/repositories/wallet-repository.ts`](<../apps/wallet-server/src/repositories/wallet-repository.ts>)

## 作業内容

- 同じネットワークの同じ出力を複数の有効な送金案に割り当てないよう、選択結果を保存する。
- 却下や作成失敗時の解放条件を定め、送信結果不明の出力は保持する。

## 完了条件

- [ ] 同じ出力を使う並行申請が両方成功することはない。
- [ ] 再起動後も予約を判別でき、解放済みの未使用出力を再選択できる。
