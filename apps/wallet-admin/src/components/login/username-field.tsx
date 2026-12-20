"use client";

import { useState } from "react";

export function UsernameField() {
  const [user, setUser] = useState("");
  return (
    <label className="mt-5 mb-2 block font-medium">
      ユーザーID
      <input
        className="mt-2 block h-10 w-full rounded-md border border-slate-300 px-3 text-base font-normal sm:text-sm"
        name="user"
        autoComplete="username"
        required
        value={user}
        onChange={(event) => setUser(event.target.value)}
      />
    </label>
  );
}
