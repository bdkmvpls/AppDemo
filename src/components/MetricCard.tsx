import { Check, Copy } from "lucide-react";
import type { ReactNode } from "react";
import type { Address } from "viem";

type MetricCardProps = {
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
  address?: Address;
  copied: string;
  onCopy: (address: string) => void;
};

export function MetricCard({ icon, label, value, detail, address, copied, onCopy }: MetricCardProps) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#10131d]/70 p-5">
      <div className="mb-4 flex items-center gap-2 text-xs text-slate-500">
        <span className="text-violet-300">{icon}</span>{label}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-sm text-slate-200">{value}</span>
        {address && (
          <button onClick={() => void onCopy(address)} className="text-slate-500 transition hover:text-white" aria-label={`Copy ${label} address`}>
            {copied === address ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
          </button>
        )}
      </div>
      <p className="mt-1.5 truncate text-xs text-slate-500">{detail}</p>
    </div>
  );
}
