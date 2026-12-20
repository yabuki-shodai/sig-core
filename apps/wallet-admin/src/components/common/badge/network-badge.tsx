import { Bitcoin, FlaskConical } from "lucide-react";
import { connection } from "next/server";
import { config } from "@/configs/config";

export default async function NetworkBadge() {
  await connection();
  const mainnet = config.bitcoinNetwork === "mainnet";
  const Icon = mainnet ? Bitcoin : FlaskConical;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap sm:gap-2 sm:px-3 sm:text-sm ${mainnet ? "bg-blue-50 text-blue-800" : "bg-amber-50 text-amber-900"}`}
    >
      <Icon
        size={16}
        className={`hidden min-[360px]:block ${mainnet ? "text-primary" : "text-warning"}`}
      />
      {mainnet ? "Bitcoin Mainnet" : "Bitcoin Testnet"}
    </span>
  );
}
