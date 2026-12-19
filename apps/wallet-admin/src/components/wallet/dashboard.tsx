"use client";

import { useActionState, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Bitcoin,
  CircleAlert,
  CircleCheck,
  Copy,
  KeyRound,
  Plus,
  ScanLine,
  ShieldCheck,
} from "lucide-react";
import { registerWallet } from "@/handlers/wallet/create-handler";
import type { Result } from "@/dto/wallet-response";

function Receive({ address }: { address: string }) {
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setMessage("コピーしました");
    } catch {
      setMessage("アドレスを選択して手動でコピーしてください。");
    }
  }
  return (
    <div className="receive">
      <QRCodeSVG value={address} size={156} marginSize={4} title="受取アドレスの QR コード" />
      <div>
        <code>{address}</code>
        <button onClick={copy}>
          <Copy size={16} />
          アドレスをコピー
        </button>
        <small role="status">{message}</small>
      </div>
    </div>
  );
}

export default function Dashboard({ initial }: { initial: Result }) {
  const [{ wallet, error }, register, pending] = useActionState(
    async () => registerWallet(),
    initial,
  );
  if (error)
    return (
      <section role="alert">
        <h2>
          <CircleAlert />
          ウォレットを確認できません
        </h2>
        <p>{error}</p>
      </section>
    );
  return (
    <>
      <div className="hero">
        <div className="coin" aria-hidden>
          <Bitcoin size={96} />
        </div>
        <div className="eyebrow">BITCOIN · P2WSH</div>
        <h2>2-of-2 マルチシグ</h2>
        {wallet ? (
          <>
            <p>
              <CircleCheck size={17} />
              登録済み
            </p>
            <code>ID　{wallet.id}</code>
          </>
        ) : (
          <>
            <p>Signer A と B の公開鍵を照合し、受取アドレスを作成します。</p>
            <form action={register}>
              <button disabled={pending}>
                <Plus size={18} />
                {pending ? "登録中…" : "ウォレットを登録"}
              </button>
            </form>
          </>
        )}
      </div>
      <div className="panels">
        <section>
          <h2>
            <ScanLine />
            受取アドレス
          </h2>
          {wallet ? (
            <Receive address={wallet.address} />
          ) : (
            <div className="empty">
              <ScanLine size={40} />
              登録後にアドレスと QR コードが表示されます。
            </div>
          )}
          <p>Bitcoin Testnet 専用です。メインネットの BTC は送らないでください。</p>
        </section>
        <section>
          <h2>
            <ShieldCheck />
            署名者
          </h2>
          {["A", "B"].map((slot) => (
            <div className="row signer" key={slot}>
              <strong>
                <KeyRound size={18} />
                Signer {slot}
              </strong>
              <span className={wallet ? "done" : ""}>{wallet ? "登録済み" : "未登録"}</span>
            </div>
          ))}
          <p>登録状態のみを表示しています。稼働状況は確認していません。</p>
        </section>
      </div>
    </>
  );
}
