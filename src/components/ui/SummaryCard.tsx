import type { ReactNode } from "react";
import { formatAmount } from "../../lib/format";
import type { ModeBalances } from "../../lib/totals";

interface SummaryCardProps {
  label: ReactNode;
  net: number;
  totalIn: number;
  totalOut: number;
  badge?: ReactNode;
  /** When given, adds a row splitting the balance into cash and online. */
  modes?: ModeBalances;
}

function ModeBalance({ label, value }: { label: string; value: number }) {
  return (
    <p className="flex items-baseline gap-1.5">
      <span className="text-[11px] text-fg-muted">{label}</span>
      <span className={`tabular text-xs font-semibold ${value < 0 ? "text-out" : "text-fg"}`}>{formatAmount(value)}</span>
    </p>
  );
}

export default function SummaryCard({ label, net, totalIn, totalOut, badge, modes }: SummaryCardProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border/10 bg-surface shadow-card">
      <div className="flex items-start justify-between gap-3 px-3.5 pb-2 pt-3">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-fg-muted">{label}</div>
          <p className={`tabular truncate text-2xl font-bold tracking-tight ${net < 0 ? "text-out" : "text-fg"}`}>
            {formatAmount(net)}
          </p>
        </div>
        {badge}
      </div>
      {modes && (
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 border-t border-border/10 px-3.5 py-1.5">
          <ModeBalance label="In cash" value={modes.cash} />
          <ModeBalance label="Online" value={modes.online} />
          {modes.unspecified !== null && <ModeBalance label="No mode" value={modes.unspecified} />}
        </div>
      )}
      <div className="grid grid-cols-2 border-t border-border/10">
        <div className="px-3.5 py-2">
          <p className="text-[11px] text-fg-muted">Cash in</p>
          <p className="tabular text-sm font-semibold text-in">{formatAmount(totalIn)}</p>
        </div>
        <div className="border-l border-border/10 px-3.5 py-2">
          <p className="text-[11px] text-fg-muted">Cash out</p>
          <p className="tabular text-sm font-semibold text-out">{formatAmount(totalOut)}</p>
        </div>
      </div>
    </div>
  );
}
