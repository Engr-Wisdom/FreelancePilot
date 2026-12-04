"use client";

import Link from "next/link";
import { CheckCircle2, Circle, PlayCircle, ChevronRight } from "lucide-react";

interface TaskItem {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueDate?: string | null;
  projectName?: string | null;
}

interface TaskOverviewProps {
  tasks: TaskItem[];
  loading?: boolean;
}

const statusIcons: Record<string, typeof Circle> = {
  TODO: Circle,
  IN_PROGRESS: PlayCircle,
  COMPLETED: CheckCircle2,
};

const statusColors: Record<string, string> = {
  TODO: "text-slate-400",
  IN_PROGRESS: "text-blue-500",
  COMPLETED: "text-green-500",
};

const priorityStyles: Record<string, string> = {
  LOW: "bg-slate-100 text-slate-600",
  MEDIUM: "bg-amber-100 text-amber-700",
  HIGH: "bg-red-100 text-red-700",
};

function formatDate(d?: string | null): string {
  if (!d) return "No due date";
  try {
    return new Date(d).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "—";
  }
}

export default function TaskOverview({ tasks, loading }: TaskOverviewProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-slate-900">Upcoming Tasks</h2>
          <p className="mt-1 text-xs text-slate-500">Your priority items</p>
        </div>
        <Link
          href="/dashboard/tasks"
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
      ) : tasks.length === 0 ? (
        <div className="mt-4 flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400">
          No pending tasks
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {tasks.map((task) => {
            const Icon = statusIcons[task.status] || Circle;
            return (
              <li
                key={task.id}
                className="flex items-start gap-3 rounded-xl border border-slate-100 p-3 transition hover:bg-slate-50"
              >
                <Icon
                  size={18}
                  className={`mt-0.5 shrink-0 ${
                    statusColors[task.status] || "text-slate-400"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800">
                    {task.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    {task.projectName && <span>{task.projectName}</span>}
                    <span>·</span>
                    <span>{formatDate(task.dueDate)}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium ${
                        priorityStyles[task.priority] || priorityStyles.MEDIUM
                      }`}
                    >
                      {task.priority}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}