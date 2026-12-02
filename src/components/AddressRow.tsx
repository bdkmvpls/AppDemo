import { Check, Copy } from "lucide-react";
import type { Address } from "viem";
import { shortAddress } from "../utils/format";

type AddressRowProps = {
  label: string;
  address?: Address;
  ratio?: bigint;
  copied: string;
  onCopy: (address: string) => void;
};

export function AddressRow({ label, address, ratio, copied, onCopy }: AddressRowProps) {
  const percent = ratio === undefined
    ? "—"
    : `${ratio / 100n}${ratio % 100n === 0n ? "" : `.${(ratio % 100n).toString().padStart(2, "0").replace(/0$/, "")}`}%`;

  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs text-slate-500">{label}</span>
        <span className="rounded-md bg-white/[0.05] px-2 py-1 text-xs font-medium text-slate-300">
          {percent}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-slate-300">{shortAddress(address)}</span>
        {address && (
          <button onClick={() => void onCopy(address)} className="text-slate-500 transition hover:text-white" aria-label={`Copy ${label} address`}>
            {copied === address ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
          </button>
        )}
      </div>
    </div>
  );
}
