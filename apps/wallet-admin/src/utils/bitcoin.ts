export function formatBtc(sats: number) {
  const digits = Math.abs(sats).toString().padStart(9, "0");
  return (sats < 0 ? "−" : "") + digits.slice(0, -8) + "." + digits.slice(-8);
}

// 小数を浮動小数点で乗算せず、8桁に揃えた整数として読む。
export function parseBtc(value: string): number | null {
  if (!/^\d{1,8}(\.\d{1,8})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const sats = Number(whole + fraction.padEnd(8, "0"));
  return sats > 0 && sats <= 2_100_000_000_000_000 ? sats : null;
}
