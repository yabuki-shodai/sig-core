# SigCore

SigCoreは、複数の暗号資産に対応するマルチシグウォレット管理システムです。

## 設計

- [Bitcoin 2-of-2 ウォレットの基本設計](docs/architecture/bitcoin-2-of-2.md)

## フォルダー構成

```
SigCore/
├── apps/
│   ├── wallet-admin/      # TypeScript
│   ├── wallet-server/     # TypeScript
│   ├── approval-admin/    # TypeScript
│   ├── approval-server/   # TypeScript
│   └── signer-server/     # TypeScript (AWS Lambda)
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
