"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

export function PasswordField({ newPassword = false }) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <label className="mt-5 mb-2 block font-medium" htmlFor="password">
        {newPassword ? "新しいパスワード" : "パスワード"}
      </label>
      <div className="relative">
        <input
          className="h-10 w-full rounded-md border border-slate-300 px-3 pr-12 text-base sm:text-sm"
          id="password"
          name="password"
          type={visible ? "text" : "password"}
          autoComplete={newPassword ? "new-password" : "current-password"}
          required
        />
        <button
          className="absolute inset-y-0 right-0 w-10 text-muted hover:text-ink"
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? "パスワードを隠す" : "パスワードを表示"}
        >
          {visible ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </div>
    </>
  );
}
