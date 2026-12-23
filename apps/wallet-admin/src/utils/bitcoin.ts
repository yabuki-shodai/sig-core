export function formatBtc(sats: number) {
  const digits = Math.abs(sats).toString().padStart(9, "0");
  return (sats < 0 ? "−" : "") + digits.slice(0, -8) + "." + digits.slice(-8);
}
