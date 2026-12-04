"use client";

import Link from "next/link";
import {
  Users,
  FolderKanban,
  FileText,
  Receipt,
  CheckSquare,
  Bell,
  Activity,
} from "lucide-react";

interface Activity {
  id: string;
  activityType: string;
  description: string;
  createdAt: string;
}

interface RecentActivitiesProps {
  activities: Activity[];
  loading?: boolean;
}

const typeConfig: Record<
  string,
  { icon: typeof Users; bg: string; color: string; label: string }
> = {
  CLIENT: {
    icon: Users,
    bg: "bg-purple-50",
    color: "text-purple-600",
    label: "Client",
  },
  PROJECT: {
    icon: FolderKanban,
    bg: "bg-blue-50",
    color: "text-blue-600",
    label: "Project",
  },
  PROPOSAL: {
    icon: FileText,
    bg: "bg-amber-50",
    color: "text-amber-600",
    label: "Proposal",
  },
  INVOICE: {
    icon: Receipt,
    bg: "bg-green-50",
    color: "text-green-600",
    label: "Invoice",
  },
  TASK: {
    icon: CheckSquare,
    bg: "bg-red-50",
    color: "text-red-600",
    label: "Task",
  },
  NOTIFICATION: {
    icon: Bell,
    bg: "bg-slate-50",
    color: "text-slate-600",
    label: "Notification",
  },
};

function relativeTime(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diffSec < 60) return "just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    const days = Math.floor(diffSec / 86400);
    if (days < 7) return `${days}d ago`;
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export default function RecentActivities({
  activities,
  loading,
}: RecentActivitiesProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-slate-900">Recent Activity</h2>
          <p className="mt-1 text-xs text-slate-500">Latest events in your workspace</p>
        </div>
      </div>

      {loading ? (
        <div className="mt-4 space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : activities.length === 0 ? (
        <div className="mt-4 flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400">
          <Activity size={22} className="mb-2 text-slate-300" />
          No activity yet
        </div>
      ) : (
        <ul className="mt-4 space-y-1">
          {activities.slice(0, 8).map((activity) => {
            const cfg = typeConfig[activity.activityType] || typeConfig.NOTIFICATION;
            const Icon = cfg.icon;
            return (
              <li
                key={activity.id}
                className="flex items-start gap-3 rounded-xl p-2 transition hover:bg-slate-50"
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${cfg.bg} ${cfg.color}`}
                >
                  <Icon size={15} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-slate-700">
                    <span className="font-medium">{cfg.label}:</span>{" "}
                    {activity.description}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {relativeTime(activity.createdAt)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}