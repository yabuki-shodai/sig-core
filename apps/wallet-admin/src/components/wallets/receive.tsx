"use client";

import { Copy } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";

export default function Receive({ address }: { address: string }) {
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setMessage("コピーしました");
    } catch {
      console.error("[wallet-admin] Failed to copy wallet address to clipboard");
      setMessage("アドレスを選択して手動でコピーしてください。");
    }
  }
  return (
    <div className="flex flex-1 flex-col items-center gap-4 py-4 sm:flex-row md:flex-col xl:flex-row">
      <QRCodeSVG
        value={address}
        size={148}
        marginSize={4}
        className="shrink-0"
        title="受取アドレスの QR コード"
      />
      <div className="min-w-0">
        <code className="block font-mono leading-6 break-all select-all">{address}</code>
        <button className="secondary mt-4" onClick={copy}>
          <Copy size={16} />
          アドレスをコピー
        </button>
        <p className="text-muted empty:hidden" role="status">
          {message}
        </p>
      </div>
    </div>
  );
}
