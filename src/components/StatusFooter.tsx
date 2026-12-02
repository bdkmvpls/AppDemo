import { ExternalLink } from "lucide-react";

export function StatusFooter() {
  return (
    <>
      <section className="mt-4 rounded-2xl border border-white/[0.08] bg-[#10131d]/70 px-5 py-4">
        <div className="flex flex-col gap-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Connected to Sepolia testnet
          </p>
          <a
            className="inline-flex items-center gap-1.5 transition hover:text-slate-300"
            href="https://sepolia.etherscan.io"
            target="_blank"
            rel="noreferrer"
          >
            Open Sepolia Explorer <ExternalLink size={12} />
          </a>
        </div>
      </section>
      <footer className="mt-8 flex items-center justify-between text-[11px] text-slate-600">
        <span>Tracker · Test environment</span>
        <span>Sepolia · Chain ID 11155111</span>
      </footer>
    </>
  );
}
