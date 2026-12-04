"use client";

interface RevenuePoint {
  month: string;
  revenue: number;
}

interface RevenueChartProps {
  data: RevenuePoint[];
  loading?: boolean;
}

const currencySymbols: Record<string, string> = {
  USD: "$", EUR: "€", GBP: "£", NGN: "₦",
};

function formatMoney(n: number): string {
  return `$${n.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export default function RevenueChart({ data, loading }: RevenueChartProps) {
  const max = Math.max(1, ...data.map((d) => d.revenue));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-slate-900">Revenue Trend</h2>
          <p className="mt-1 text-xs text-slate-500">
            Last 6 months of completed payments
          </p>
        </div>
      </div>

      {loading ? (
        <div className="mt-6 h-48 animate-pulse rounded-xl bg-slate-100" />
      ) : data.length === 0 ? (
        <div className="mt-6 flex h-48 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400">
          No completed payments yet
        </div>
      ) : (
        <div className="mt-6 flex h-48 items-end gap-3">
          {data.map((point) => {
            const heightPct = (point.revenue / max) * 100;
            return (
              <div
                key={point.month}
                className="flex flex-1 flex-col items-center gap-2"
              >
                <div className="flex h-full w-full flex-col justify-end">
                  <div
                    className="w-full rounded-t-lg bg-gradient-to-t from-blue-500 to-blue-400 transition-all hover:from-blue-600 hover:to-blue-500"
                    style={{ height: `${Math.max(heightPct, 3)}%` }}
                    title={formatMoney(point.revenue)}
                  />
                </div>
                <p className="text-[10px] text-slate-500">{point.month}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}