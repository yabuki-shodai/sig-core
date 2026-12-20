"use client";

import { useEffect } from "react";

export default function SessionExpiry({ expiresAt }: { expiresAt: number }) {
  useEffect(() => {
    const deadline = expiresAt * 1000;
    const signIn = () => window.location.replace("/login");
    const checkExpiry = () => {
      if (Date.now() >= deadline) signIn();
    };
    const timeout = window.setTimeout(signIn, Math.max(0, deadline - Date.now()));
    document.addEventListener("visibilitychange", checkExpiry);
    window.addEventListener("pageshow", checkExpiry);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", checkExpiry);
      window.removeEventListener("pageshow", checkExpiry);
    };
  }, [expiresAt]);

  return null;
}
