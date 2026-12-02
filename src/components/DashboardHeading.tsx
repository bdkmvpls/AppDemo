import { RefreshCw } from "lucide-react";

type DashboardHeadingProps = {
  refreshing: boolean;
  disabled: boolean;
  onRefresh: () => void;
};

export function DashboardHeading({ refreshing, disabled, onRefresh }: DashboardHeadingProps) {
  return (
    <section className="mb-9 flex flex-col justify-between gap-5 md:flex-row md:items-end">
      <div>
        <p className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-violet-300">
          <span className="h-px w-5 bg-violet-400" /> Protocol overview
        </p>
        <h1 className="text-3xl font-semibold tracking-[-0.04em] text-white sm:text-[42px]">Distribution dashboard</h1>
        <p className="mt-2 text-sm text-slate-400">Monitor token approvals and manage protocol distributions.</p>
      </div>
      <button
        onClick={onRefresh}
        disabled={refreshing || disabled}
        className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-xl border border-white/10 bg-white/[0.035] px-3.5 text-sm text-slate-300 transition hover:border-white/20 hover:bg-white/[0.07] disabled:cursor-not-allowed disabled:opacity-40 md:self-auto"
      >
        <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
        Refresh data
      </button>
    </section>
  );
}
