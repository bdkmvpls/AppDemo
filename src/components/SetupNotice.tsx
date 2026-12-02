import { CircleHelp } from "lucide-react";

export function SetupNotice() {
  return (
    <div className="mb-6 rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-5 text-sm text-amber-100">
      <div className="flex items-start gap-3">
        <CircleHelp className="mt-0.5 shrink-0 text-amber-300" size={18} />
        <div>
          <p className="font-semibold">Contract addresses required</p>
          <p className="mt-1 leading-6 text-amber-100/70">
            Copy <code className="rounded bg-black/20 px-1.5 py-0.5">.env.example</code> to <code className="rounded bg-black/20 px-1.5 py-0.5">.env</code>, set the Sepolia token, MockApp, and Distributor addresses, then restart the dev server.
          </p>
        </div>
      </div>
    </div>
  );
}
