import { ArrowDownToLine, ArrowUpRight, Coins, LockKeyhole, LoaderCircle, Play, Zap } from "lucide-react";
import type { Address } from "viem";
import { formatAmount } from "../utils/format";
import { AddressRow } from "./AddressRow";

type DistributorPanelProps = {
  devAddress?: Address;
  marketingAddress?: Address;
  devRatio?: bigint;
  marketingRatio?: bigint;
  distributableFunds?: bigint;
  tokenSymbol: string;
  tokenDecimals: number;
  copied: string;
  onCopy: (address: string) => void;
  isAppOwner: boolean;
  canExecute: boolean;
  executing: boolean;
  onExecute: () => void;
  isDev: boolean;
  canDistribute: boolean;
  distributing: boolean;
  onDistribute: () => void;
};

export function DistributorPanel({
  devAddress,
  marketingAddress,
  devRatio,
  marketingRatio,
  distributableFunds,
  tokenSymbol,
  tokenDecimals,
  copied,
  onCopy,
  isAppOwner,
  canExecute,
  executing,
  onExecute,
  isDev,
  canDistribute,
  distributing,
  onDistribute,
}: DistributorPanelProps) {
  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#10131d]/90 p-5 sm:p-7">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-300">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-400/10 text-sky-300">
            <ArrowDownToLine size={15} />
          </span>
          Distribution
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-md border border-white/[0.08] px-2 py-1 text-[10px] uppercase tracking-wider text-slate-500">
            Contract
          </span>
        </div>
      </div>
      <div className="space-y-4">
        <AddressRow label="Developer" address={devAddress} ratio={devRatio} copied={copied} onCopy={onCopy} />
        <AddressRow
          label="Marketing"
          address={marketingAddress}
          ratio={marketingRatio}
          copied={copied}
          onCopy={onCopy}
        />
      </div>
      <div className="my-5 border-t border-white/[0.07]" />
      <div className="rounded-xl border border-violet-400/15 bg-violet-400/[0.04] p-4">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
          <Coins size={14} className="text-violet-300" />
          Distributable Funds
        </div>
        <p className="mt-2 text-2xl font-semibold tracking-tight text-white">
          {distributableFunds === undefined
            ? "Loading..."
            : `${formatAmount(distributableFunds, tokenDecimals, 6)} ${tokenSymbol}`}
        </p>
        <p className="mt-1 text-[11px] text-slate-500">Current {tokenSymbol} balance held by MockApp</p>
      </div>
      <div className="my-5 border-t border-white/[0.07]" />
      <div className="space-y-3">
        <button
          onClick={onExecute}
          disabled={!canExecute || executing}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {executing ? <LoaderCircle size={16} className="animate-spin" /> : <Play size={15} />}
          {executing ? "Executing..." : "Execute"}
          {!executing && <ArrowUpRight size={15} className="ml-auto" />}
        </button>
        <button
          onClick={onDistribute}
          disabled={!canDistribute || distributing}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-500 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-950/30 transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:bg-white/[0.07] disabled:text-slate-500 disabled:shadow-none"
        >
          {distributing ? <LoaderCircle size={16} className="animate-spin" /> : <Zap size={16} />}
          {distributing ? "Distributing..." : "Distribute funds"}
          {!distributing && <ArrowUpRight size={15} className="ml-auto" />}
        </button>
      </div>
      <div className="mt-3 space-y-1.5 text-[11px] text-slate-500">
        <p className="flex items-center justify-center gap-1.5">
          <LockKeyhole size={12} />
          {isAppOwner ? "Authorized App owner" : "Only the App owner can execute"}
        </p>
        <p className="flex items-center justify-center gap-1.5">
          <LockKeyhole size={12} />
          {isDev ? "Authorized developer wallet" : "Only the developer wallet can distribute"}
        </p>
      </div>
    </section>
  );
}
