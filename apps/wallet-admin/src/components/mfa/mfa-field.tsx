"use client";

import { QRCodeSVG } from "qrcode.react";

export function MfaField({ uri }: { uri?: string }) {
  return (
    <>
      {uri && (
        <div className="flex flex-col items-center gap-3">
          <p>認証アプリで QR コードを読み取ってください。</p>
          <QRCodeSVG value={uri} size={180} marginSize={4} title="認証アプリ登録用 QR コード" />
        </div>
      )}
      <label className="mt-5 mb-2 block font-medium" htmlFor="code">
        認証アプリの確認コード
      </label>
      <input
        className="h-10 w-full rounded-md border border-slate-300 px-3 text-base sm:text-sm"
        id="code"
        name="code"
        required
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
      />
    </>
  );
}
