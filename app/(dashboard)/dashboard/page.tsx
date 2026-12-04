"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Users,
  FolderKanban,
  DollarSign,
  Clock,
  AlertCircle,
  RefreshCw,
  Loader2,
  X,
} from "lucide-react";
import StatCard from "@/app/components/dashboard/StatCard";
import RevenueChart from "@/app/components/dashboard/RevenueChart";
import TaskOverview from "@/app/components/dashboard/TaskOverview";
import ProjectOverview from "@/app/components/dashboard/ProjectOverview";
import RecentActivities from "@/app/components/dashboard/RecentActivities";

interface DashboardData {
  overview: {
    totalClients: number;
    totalProjects: number;
    totalProposals: number;
    totalInvoices: number;
    totalPayments: number;
  };
  financials: {
    totalRevenue: number;
    outstanding: number;
  };
  tasks: {
    total: number;
    pending: number;
    inProgress: number;
    completed: number;
  };
  notifications: {
    unread: number;
  };
  revenueTrend: { month: string; revenue: number }[];
  upcomingTasks: any[];
  recentProjects: any[];
  recentActivities: any[];
}

function formatMoney(n: number): string {
  return `$${n.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const fetchDashboard = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");

      // Get logged-in user via profile
      const profileRes = await fetch("/api/auth/profile", {
        cache: "no-store",
      });
      const profileData = await profileRes.json();

      if (!profileRes.ok || !profileData.success || !profileData.user?.id) {
        throw new Error(
          profileData.message || "Unable to retrieve your account."
        );
      }

      // Fetch dashboard analytics
      const res = await fetch(
        `/api/dashboard?userId=${encodeURIComponent(profileData.user.id)}`,
        { cache: "no-store" }
      );
      const json = await res.json();

      if (!res.ok || !json.success || !json.dashboard) {
        throw new Error(json.message || "Unable to load dashboard.");
      }

      setData(json.dashboard);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const pendingTasks =
    data ? data.tasks.pending + data.tasks.inProgress : 0;

  return (
    <div className="space-y-8">
      {/* Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor your freelance business performance at a glance.
          </p>
        </div>
        <button
          onClick={() => fetchDashboard(true)}
          disabled={loading || refreshing}
          className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw
            size={17}
            className={refreshing ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {/* Feedback */}
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <div className="flex items-center gap-2">
            <AlertCircle size={18} />
            {error}
          </div>
          <button onClick={() => setError("")} aria-label="Dismiss">
            <X size={17} />
          </button>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Revenue"
          value={loading ? "—" : formatMoney(data?.financials.totalRevenue || 0)}
          icon={DollarSign}
          iconBg="bg-green-50"
          iconColor="text-green-600"
          subtitle="From completed payments"
        />
        <StatCard
          title="Outstanding"
          value={loading ? "—" : formatMoney(data?.financials.outstanding || 0)}
          icon={Clock}
          bg-icon
          iconBg="bg-amber-50"
          iconColor="text-amber-600"
          subtitle="Unpaid invoices"
        />
        <StatCard
          title="Active Projects"
          value={loading ? "—" : data?.overview.totalProjects || 0}
          icon={FolderKanban}
          iconBg="bg-blue-50"
          iconColor="text-blue-600"
          subtitle={`${data?.overview.totalClients || 0} clients total`}
        />
        <StatCard
          title="Pending Tasks"
          value={loading ? "—" : pendingTasks}
          icon={Users}
          iconBg="bg-purple-50"
          iconColor="text-purple-600"
          subtitle={`${data?.tasks.completed || 0} completed`}
        />
      </div>

      {/* Revenue + Tasks row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <RevenueChart data={data?.revenueTrend || []} loading={loading} />
        <TaskOverview tasks={data?.upcomingTasks || []} loading={loading} />
      </div>

      {/* Projects + Activities row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ProjectOverview
          projects={data?.recentProjects || []}
          loading={loading}
        />
        <RecentActivities
          activities={data?.recentActivities || []}
          loading={loading}
        />
      </div>

      {/* Full loading overlay (first load only) */}
      {loading && !data && (
        <div className="flex items-center justify-center py-4 text-sm text-slate-500">
          <Loader2 size={16} className="mr-2 animate-spin" />
          Loading dashboard data...
        </div>
      )}
    </div>
  );
}