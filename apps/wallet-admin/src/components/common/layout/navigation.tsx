"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Activity,
  ArrowLeftRight,
  ChevronDown,
  ClipboardCheck,
  FilePenLine,
  KeyRound,
  Menu,
  ScrollText,
  Send,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";

const groups = [
  {
    title: "資産管理",
    items: [
      { href: "/wallets", label: "ウォレット", icon: Wallet },
      { href: "/transfer-requests", label: "送金申請", icon: Send },
      { href: "/transactions", label: "トランザクション", icon: ArrowLeftRight },
    ],
  },
  {
    title: "署名・承認",
    items: [
      { href: "/signers", label: "署名者", icon: KeyRound },
      { href: "/signing-requests", label: "署名リクエスト", icon: FilePenLine },
      { href: "/approvals", label: "承認管理", icon: ClipboardCheck },
      { href: "/signing-policies", label: "署名ポリシー", icon: ShieldCheck },
    ],
  },
  {
    title: "システム管理",
    items: [
      { href: "/system-status", label: "システム状態", icon: Activity },
      { href: "/audit-logs", label: "監査ログ", icon: ScrollText },
      { href: "/users", label: "ユーザー管理", icon: Users },
    ],
  },
];

export default function Navigation() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <nav aria-label="メイン" className="border-b border-line bg-white md:border-r md:border-b-0">
      <button
        className="h-10 w-full px-4 md:hidden"
        aria-controls="navigation-items"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Menu size={16} />
        メニュー
        <ChevronDown size={16} className={`ml-auto ${open ? "rotate-180" : ""}`} />
      </button>
      <div
        id="navigation-items"
        className={`${open ? "block" : "hidden"} max-h-[calc(100dvh-96px)] space-y-6 overflow-y-auto px-3 py-4 md:sticky md:top-14 md:block md:max-h-[calc(100dvh-56px)] md:py-6`}
      >
        {groups.map(({ title, items }) => (
          <div key={title}>
            <p className="mb-2 px-3 text-xs font-semibold text-muted">{title}</p>
            <ul aria-label={title}>
              {items.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={pathname === href ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 rounded-md px-3 py-2 font-medium hover:bg-surface aria-[current=page]:bg-blue-50 aria-[current=page]:font-semibold aria-[current=page]:text-primary"
                  >
                    <Icon size={18} />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
