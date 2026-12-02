import { Activity, ChevronDown, LoaderCircle, Wallet } from "lucide-react";
import type { Address } from "viem";
import { shortAddress } from "../utils/format";

type WalletHeaderProps = {
  account?: Address;
  onSepolia: boolean;
  connecting: boolean;
  onConnect: () => void;
};

export function WalletHeader({ account, onSepolia, connecting, onConnect }: WalletHeaderProps) {
  return (
    <header className="border-b border-white/[0.07]">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-5 sm:px-8">
        <a className="flex items-center gap-3" href="#" aria-label="Orbit home">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500 text-white shadow-lg shadow-violet-950/50">
            <Activity size={19} strokeWidth={2.5} />
          </span>
          <span className="text-[17px] font-semibold tracking-tight">orbit<span className="text-violet-400">.</span></span>
          <span className="ml-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Testnet
          </span>
        </a>
        <div className="flex items-center gap-3">
          <span className={`hidden items-center gap-2 rounded-full border px-3 py-2 text-xs sm:flex ${onSepolia ? "border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-300" : "border-white/10 bg-white/[0.03] text-slate-400"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${onSepolia ? "bg-emerald-400" : "bg-slate-500"}`} />
            {onSepolia ? "Sepolia connected" : "Sepolia"}
          </span>
          <button
            onClick={onConnect}
            disabled={connecting}
            className="flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-violet-100 disabled:opacity-60"
          >
            {connecting ? <LoaderCircle size={16} className="animate-spin" /> : <Wallet size={16} />}
            {account ? shortAddress(account) : "Connect wallet"}
            {account && <ChevronDown size={14} className="text-slate-500" />}
          </button>
        </div>
      </div>
    </header>
  );
}
