import Link from "next/link";
import { Suspense } from "react";
import NetworkBadge from "@/components/common/badge/network-badge";
import { Layers, LogOut } from "lucide-react";
import { logout } from "@/app/(auth)/actions";

export default function Header({ showLogout = false }) {
  return (
    <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-line bg-white px-3 sm:px-6">
      <Link
        href="/wallets"
        className="flex items-center gap-2 text-lg font-bold tracking-tight sm:text-xl"
      >
        <Layers className="size-7 rounded-md bg-primary p-1 text-white sm:size-8" />
        SigCore
      </Link>
      <div className="flex items-center gap-2 sm:gap-6">
        <Suspense fallback={null}>
          <NetworkBadge />
        </Suspense>
        {showLogout && (
          <form action={logout} className="flex items-center">
            <span className="mr-2 h-5 border-l border-line sm:mr-4" />
            <button
              className="size-9 hover:bg-surface hover:text-primary-hover sm:w-auto sm:px-2"
              aria-label="ログアウト"
            >
              <LogOut size={16} />
              <span className="hidden sm:inline">ログアウト</span>
            </button>
          </form>
        )}
      </div>
    </header>
  );
}
