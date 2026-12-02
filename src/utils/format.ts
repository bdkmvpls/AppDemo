import { formatUnits } from "viem";

export function shortAddress(address?: string) {
  return address ? `${address.slice(0, 6)}...${address.slice(-4)}` : "Not configured";
}

export function formatAmount(value: bigint, decimals: number, precision = 2) {
  const amount = Number(formatUnits(value, decimals));
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: precision,
    minimumFractionDigits: 0,
  }).format(amount);
}
