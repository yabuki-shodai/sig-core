# 010 申請から送金案を作成して保存する

[タスク一覧](README.md) · 前提タスク　[002](002-transfer-storage.md)、[007](007-reserve-inputs.md)、[008](008-bind-change.md)、[009](009-build-psbt.md)

## 対象

- [`apps/wallet-server/src/services/transfer-requests.ts`](<../apps/wallet-server/src/services/transfer-requests.ts>)
- [`apps/wallet-server/src/handlers/wallet`](<../apps/wallet-server/src/handlers/wallet>)

## 作業内容

- 申請済みの内容を読み、入力選択から未署名PSBT保存までを管理者向けの処理として接続する。
- 承認対象を一意に識別できるようにし、同じ申請への再実行で有効な案が重複しないようにする。

## 完了条件

- [ ] 正常終了すると申請IDから送金案と未署名PSBTを取得できる。
- [ ] 残高不足、照会障害、保存失敗で中途半端な送金案や予約が残らない。
