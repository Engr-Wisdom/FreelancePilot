"use client";

import Link from "next/link";
import { FolderKanban, ChevronRight } from "lucide-react";

interface ProjectItem {
  id: string;
  title: string;
  status: string;
  budget?: string | null;
  currency?: string | null;
  dueDate?: string | null;
  clientName?: string | null;
}

interface ProjectOverviewProps {
  projects: ProjectItem[];
  loading?: boolean;
}

const statusStyles: Record<string, string> = {
  OPEN: "bg-slate-100 text-slate-700",
  IN_PROGRESS: "bg-blue-100 text-blue-700",
  COMPLETED: "bg-green-100 text-green-700",
  CANCELLED: "bg-red-100 text-red-700",
};

const statusLabels: Record<string, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const currencySymbols: Record<string, string> = {
  USD: "$", EUR: "€", GBP: "£", NGN: "₦",
};

function formatBudget(
  budget?: string | null,
  currency?: string | null
): string {
  if (!budget) return "—";
  const code = currency || "USD";
  const symbol = currencySymbols[code] || code + " ";
  const num = Number(budget);
  if (!Number.isFinite(num)) return "—";
  return `${symbol}${num.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export default function ProjectOverview({
  projects,
  loading,
}: ProjectOverviewProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-slate-900">Recent Projects</h2>
          <p className="mt-1 text-xs text-slate-500">Latest projects you created</p>
        </div>
        <Link
          href="/dashboard/projects"
          className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
        >
          View all <ChevronRight size={14} />
        </Link>
      </div>

      {loading ? (
        <div className="mt-4 space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="mt-4 flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400">
          No projects yet
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {projects.map((project) => (
            <li
              key={project.id}
              className="flex items-start gap-3 rounded-xl border border-slate-100 p-3 transition hover:bg-slate-50"
            >
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <FolderKanban size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">
                  {project.title}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  {project.clientName && <span>{project.clientName}</span>}
                  <span>·</span>
                  <span>{formatBudget(project.budget, project.currency)}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-medium ${
                      statusStyles[project.status] || statusStyles.OPEN
                    }`}
                  >
                    {statusLabels[project.status] || project.status}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}