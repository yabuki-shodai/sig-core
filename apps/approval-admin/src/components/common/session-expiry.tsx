"use client";

import { useEffect } from "react";

export function SessionExpiry({ expiresAt }: { expiresAt: number }) {
  useEffect(() => {
    const reload = () => window.location.reload();
    const timer = window.setTimeout(
      reload,
      Math.max(0, expiresAt - Date.now()),
    );
    function restore(event: PageTransitionEvent) {
      if (event.persisted) reload();
    }
    function hide() {
      document.body.hidden = true;
    }
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
    };
  }, [expiresAt]);
  return null;
}
