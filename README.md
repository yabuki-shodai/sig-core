# SigCore

SigCoreは、複数の暗号資産に対応するマルチシグウォレット管理システムです。

## フォルダー構成

```
SigCore/
├── apps/
│   ├── wallet-admin/      # TypeScript
│   ├── wallet-server/     # TypeScript
│   ├── approval-admin/    # TypeScript
│   ├── approval-server/   # TypeScript
│   └── signer-server/     # Rust
│
├── packages/
│   ├── bitcoin/
│   └── types/
│
├── docs/
├── pnpm-workspace.yaml
├── package.json
└── README.md
```

## 各サーバーの権限
### Wallet Server
| 権限 | Wallet Server | Approval Server | Signer A | Signer B |
|---|:---:|:---:|:---:|:---:|
| ウォレット作成 | ○ | × | × | × |
| アドレス生成 | ○ | × | × | × |
| 残高管理 | ○ | × | × | × |
| 内部台帳管理 | ○ | × | × | × |
| 未署名TX生成 | ○ | × | × | × |
| 承認依頼 | ○ | × | × | × |
| 承認管理 | × | ○ | × | × |
| 承認情報取得 | ○ | ○ | ○ | ○ |
| 承認証明の検証 | ○ | ○ | ○ | ○ |
| 署名依頼 | ○ | × | × | × |
| 秘密鍵Aによる署名 | × | × | ○ | × |
| 秘密鍵Bによる署名 | × | × | × | ○ |
| 署名集約 | ○ | × | × | × |
| TX送信 | ○ | × | × | × |
| TX監視 | ○ | × | × | × |
| 自身の監査ログ記録 | ○ | ○ | ○ | ○ |



## 暗号資産送付の流れ
1. wallet server が承認依頼
2. approve server が管理者による承認を確認
3. wallet serverがsignerA,Bに署名依頼
4. signerA,Bがapprove serverに承認されたトランザクションと一致することを確認
5. 署名を行い、wallet serverに結果を返す。
6. wallet serverがトランザクションを送信
