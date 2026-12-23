# 008 送金案にお釣りアドレスを割り当てる

[タスク一覧](README.md) · 前提タスク　[006](006-coin-selection.md)、[007](007-reserve-inputs.md)

## 対象

- [`apps/wallet-server/src/services/wallet-addresses.ts`](<../apps/wallet-server/src/services/wallet-addresses.ts>)
- [`apps/wallet-server/src/repositories/wallet-repository.ts`](<../apps/wallet-server/src/repositories/wallet-repository.ts>)

## 作業内容

- お釣りが必要な送金案から既存の issueChange を利用し、アドレスと導出位置を記録する。
- 同じ送金案の再取得や再試行では保存済みの割り当てを利用する。

## 完了条件

- [ ] お釣りなしの取引で新規アドレスが発行されない。
- [ ] お釣りありの場合、同じ送金案に同じ 1/index が再現される。
