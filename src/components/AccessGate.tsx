import { LoaderCircle, LockKeyhole, RefreshCw } from "lucide-react";

type AccessGateProps = {
  title: string;
  description: string;
  loading?: boolean;
  onRetry?: () => void;
};

export function AccessGate({ title, description, loading = false, onRetry }: AccessGateProps) {
  return (
    <div className="flex min-h-[55vh] items-center justify-center">
      <section className="w-full max-w-lg rounded-2xl border border-white/[0.08] bg-[#10131d]/90 px-6 py-10 text-center sm:px-10">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-400/10 text-violet-300">
          {loading ? <LoaderCircle size={22} className="animate-spin" /> : <LockKeyhole size={22} />}
        </div>
        <h1 className="text-xl font-semibold text-white">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">{description}</p>
        {onRetry && (
          <button
            onClick={onRetry}
            className="mt-6 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/[0.08]"
          >
            <RefreshCw size={14} />
            Retry access check
          </button>
        )}
      </section>
    </div>
  );
}
