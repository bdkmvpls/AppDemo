import { useMemo } from "react";
import { Coins, LoaderCircle } from "lucide-react";
import { formatUnits } from "viem";
import type { ChartPoint } from "../types";
import { formatAmount } from "../utils/format";

type ApprovalChartProps = {
  total: bigint;
  tokenSymbol: string;
  tokenDecimals: number;
  points: ChartPoint[];
  approvalCount: number;
  blockNumber?: bigint;
  refreshing: boolean;
};

export function ApprovalChart({
  total,
  tokenSymbol,
  tokenDecimals,
  points,
  approvalCount,
  blockNumber,
  refreshing,
}: ApprovalChartProps) {
  const chart = useMemo(() => {
    const width = 720;
    const height = 220;
    const padding = { top: 16, right: 12, bottom: 30, left: 12 };
    const values = points.map((point) => Number(formatUnits(point.total, tokenDecimals)));
    const max = Math.max(...values, 1);
    const x = (index: number) =>
      padding.left + (points.length <= 1 ? 0 : (index / (points.length - 1)) * (width - padding.left - padding.right));
    const y = (value: number) => height - padding.bottom - (value / max) * (height - padding.top - padding.bottom);
    const path = values.map((value, index) => `${index === 0 ? "M" : "L"} ${x(index)} ${y(value)}`).join(" ");
    const area = `${path} L ${x(values.length - 1)} ${height - padding.bottom} L ${x(0)} ${height - padding.bottom} Z`;
    return { width, height, path, area, x, y };
  }, [points, tokenDecimals]);

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#10131d]/90 p-5 sm:p-7">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-slate-300">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-400/10 text-violet-300"><Coins size={15} /></span>
            Total approved
          </div>
          <p className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            {formatAmount(total, tokenDecimals)} <span className="text-base font-medium text-slate-400">{tokenSymbol}</span>
          </p>
          <p className="mt-2 text-xs text-slate-500">Current combined allowance to MockApp</p>
        </div>
        <span className="rounded-lg border border-emerald-400/15 bg-emerald-400/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-emerald-300">
          <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Live on Sepolia
        </span>
      </div>
      {points.length > 0 ? (
        <div>
          <svg viewBox={`0 0 ${chart.width} ${chart.height}`} className="h-[210px] w-full overflow-visible" role="img" aria-label="Total active approved token amount over time">
            {[0, 1, 2, 3].map((line) => {
              const y = 16 + (line / 3) * (chart.height - 46);
              return <line key={line} x1="0" x2={chart.width} y1={y} y2={y} stroke="rgba(255,255,255,0.055)" strokeDasharray="4 6" />;
            })}
            <defs>
              <linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#8b72ff" stopOpacity=".3" />
                <stop offset="100%" stopColor="#8b72ff" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={chart.area} fill="url(#chartFill)" />
            <path d={chart.path} fill="none" stroke="#9d8aff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={chart.x(points.length - 1)} cy={chart.y(Number(formatUnits(points[points.length - 1].total, tokenDecimals)))} r="4" fill="#c2b5ff" stroke="#151226" strokeWidth="3" />
            <text x="0" y={chart.height - 2} fill="#707789" fontSize="11">{points[0]?.date}</text>
            <text x={chart.width} y={chart.height - 2} fill="#707789" fontSize="11" textAnchor="end">{points[points.length - 1]?.date}</text>
          </svg>
          <div className="mt-1 flex justify-between border-t border-white/[0.06] pt-3 text-xs text-slate-500">
            <span>{approvalCount.toLocaleString()} approval events</span>
            <span>{blockNumber ? `Block ${blockNumber.toLocaleString()}` : "Loading block..."}</span>
          </div>
        </div>
      ) : (
        <div className="flex h-[210px] items-center justify-center rounded-xl border border-dashed border-white/[0.08] text-sm text-slate-500">
          {refreshing ? <LoaderCircle size={20} className="animate-spin text-violet-300" /> : "Approval history will appear here"}
        </div>
      )}
    </section>
  );
}
