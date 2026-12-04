"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  Bell,
  Search,
  Plus,
  Pencil,
  Trash2,
  X,
  Loader2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Circle,
  ExternalLink,
  Check,
  Mail,
  MailOpen,
  FolderKanban,
  FileText,
  Receipt,
  CreditCard,
  CheckSquare,
  Sparkles,
} from "lucide-react";

interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  readAt?: string | null;
  link?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

interface NotificationForm {
  title: string;
  message: string;
  type: string;
  link: string;
}

const emptyForm: NotificationForm = {
  title: "",
  message: "",
  type: "GENERAL",
  link: "",
};

const TYPES = [
  "GENERAL",
  "PROJECT",
  "PROPOSAL",
  "INVOICE",
  "PAYMENT",
  "TASK",
] as const;

const typeLabels: Record<string, string> = {
  GENERAL: "General",
  PROJECT: "Project",
  PROPOSAL: "Proposal",
  INVOICE: "Invoice",
  PAYMENT: "Payment",
  TASK: "Task",
};

const typeStyles: Record<string, string> = {
  GENERAL: "bg-slate-100 text-slate-700 border-slate-200",
  PROJECT: "bg-blue-50 text-blue-700 border-blue-200",
  PROPOSAL: "bg-purple-50 text-purple-700 border-purple-200",
  INVOICE: "bg-amber-50 text-amber-700 border-amber-200",
  PAYMENT: "bg-green-50 text-green-700 border-green-200",
  TASK: "bg-red-50 text-red-700 border-red-200",
};

const typeIcons: Record<string, typeof Bell> = {
  GENERAL: Sparkles,
  PROJECT: FolderKanban,
  PROPOSAL: FileText,
  INVOICE: Receipt,
  PAYMENT: CreditCard,
  TASK: CheckSquare,
};

// Relative time: "just now", "5m ago", "2h ago", "Yesterday", "Dec 1"
function relativeTime(date: string | null | undefined): string {
  if (!date) return "";
  try {
    const d = new Date(date);
    if (Number.isNaN(d.getTime())) return "";
    const diffMs = Date.now() - d.getTime();
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHr = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHr / 24);

    if (diffSec < 60) return "just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHr < 24) return `${diffHr}h ago`;
    if (diffDay === 1) return "Yesterday";
    if (diffDay < 7) return `${diffDay}d ago`;
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

function formatDate(date: string | null | undefined): string {
  if (!date) return "—";
  try {
    return new Date(date).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "—";
  }
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [userId, setUserId] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [readFilter, setReadFilter] = useState<string>("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingNotification, setEditingNotification] =
    useState<Notification | null>(null);

  const [form, setForm] = useState<NotificationForm>(emptyForm);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const profileResponse = await fetch("/api/auth/profile", {
        cache: "no-store",
      });
      const profileData = await profileResponse.json();

      if (
        !profileResponse.ok ||
        !profileData.success ||
        !profileData.user?.id
      ) {
        throw new Error(
          profileData.message || "Unable to retrieve your account."
        );
      }

      const currentUserId = profileData.user.id;
      setUserId(currentUserId);

      const res = await fetch(
        `/api/notifications?userId=${encodeURIComponent(currentUserId)}`,
        { cache: "no-store" }
      );
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(
          data.message || "Unable to retrieve notifications."
        );
      }

      setNotifications(data.notifications || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredNotifications = useMemo(() => {
    const query = search.toLowerCase().trim();
    let result = notifications;

    if (typeFilter) result = result.filter((n) => n.type === typeFilter);
    if (readFilter === "read") result = result.filter((n) => n.isRead);
    if (readFilter === "unread") result = result.filter((n) => !n.isRead);

    if (query) {
      result = result.filter((n) =>
        [n.title, n.message].some((v) => v?.toLowerCase().includes(query))
      );
    }

    return result;
  }, [notifications, search, typeFilter, readFilter]);

  const stats = useMemo(() => {
    const total = notifications.length;
    const unread = notifications.filter((n) => !n.isRead).length;
    const read = notifications.filter((n) => n.isRead).length;

    const today = new Date();
    const todayStart = Date.UTC(
      today.getUTCFullYear(),
      today.getUTCMonth(),
      today.getUTCDate()
    );
    const todayCount = notifications.filter((n) => {
      if (!n.createdAt) return false;
      const created = new Date(n.createdAt).getTime();
      return created >= todayStart;
    }).length;

    return { total, unread, read, today: todayCount };
  }, [notifications]);

  const openCreateModal = () => {
    setEditingNotification(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  };

  const openEditModal = (notification: Notification) => {
    setEditingNotification(notification);
    setForm({
      title: notification.title || "",
      message: notification.message || "",
      type: notification.type || "GENERAL",
      link: notification.link || "",
    });
    setError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingNotification(null);
    setForm(emptyForm);
    setError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!userId) {
      setError("Your account could not be verified. Please log in again.");
      return;
    }
    if (!form.title.trim()) {
      setError("Notification title is required.");
      return;
    }
    if (!form.message.trim()) {
      setError("Notification message is required.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const isEditing = Boolean(editingNotification);

      const payload = isEditing
        ? {
            userId,
            title: form.title.trim(),
            message: form.message.trim(),
            type: form.type,
            link: form.link.trim() || null,
          }
        : {
            userId,
            title: form.title.trim(),
            message: form.message.trim(),
            type: form.type,
            link: form.link.trim() || null,
          };

      const response = await fetch(
        isEditing
          ? `/api/notifications/${editingNotification!.id}`
          : "/api/notifications",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to save notification.");
      }

      setModalOpen(false);
      setEditingNotification(null);
      setForm(emptyForm);
      setSuccess(
        isEditing
          ? "Notification updated successfully."
          : "Notification created successfully."
      );

      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  // Toggle read/unread via PATCH
  const handleToggleRead = async (notification: Notification) => {
    const nextIsRead = !notification.isRead;

    try {
      setTogglingId(notification.id);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/notifications/${notification.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, isRead: nextIsRead }),
        }
      );
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to update notification.");
      }

      // Update local state for instant feedback
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notification.id
            ? {
                ...n,
                isRead: nextIsRead,
                readAt: nextIsRead ? new Date().toISOString() : null,
              }
            : n
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setTogglingId(null);
    }
  };

  // Mark all unread as read (loops PATCH calls)
  const handleMarkAllRead = async () => {
    const unread = notifications.filter((n) => !n.isRead);
    if (unread.length === 0) {
      setSuccess("All notifications are already read.");
      return;
    }

    try {
      setMarkingAll(true);
      setError("");
      setSuccess("");

      await Promise.all(
        unread.map((n) =>
          fetch(`/api/notifications/${n.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId, isRead: true }),
          })
        )
      );

      setNotifications((prev) =>
        prev.map((n) => ({
          ...n,
          isRead: true,
          readAt: n.readAt || new Date().toISOString(),
        }))
      );
      setSuccess(`Marked ${unread.length} notification${unread.length === 1 ? "" : "s"} as read.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (notification: Notification) => {
    const confirmed = window.confirm(
      `Delete notification "${notification.title}"? This cannot be undone.`
    );
    if (!confirmed) return;

    try {
      setDeletingId(notification.id);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/notifications/${notification.id}?userId=${encodeURIComponent(userId)}`,
        { method: "DELETE" }
      );
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to delete notification.");
      }

      setNotifications((prev) => prev.filter((n) => n.id !== notification.id));
      setSuccess("Notification deleted successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Stay up to date with everything happening in your workspace.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={17} />
            Refresh
          </button>
          <button
            onClick={handleMarkAllRead}
            disabled={markingAll || stats.unread === 0}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            title={stats.unread === 0 ? "No unread notifications" : "Mark all as read"}
          >
            {markingAll ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <MailOpen size={17} />
            )}
            Mark all read
          </button>
          <button
            onClick={openCreateModal}
            className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700"
          >
            <Plus size={18} />
            New Notification
          </button>
        </div>
      </div>

      {/* Feedback */}
      {success && (
        <div className="flex items-center justify-between rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {success}
          <button onClick={() => setSuccess("")} aria-label="Dismiss">
            <X size={17} />
          </button>
        </div>
      )}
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

      {/* Stats */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Total</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.total}
              </h2>
            </div>
            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <Bell size={25} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Unread</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.unread}
              </h2>
            </div>
            <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
              <Mail size={25} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Read</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.read}
              </h2>
            </div>
            <div className="rounded-xl bg-green-50 p-3 text-green-600">
              <CheckCircle2 size={25} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Today</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.today}
              </h2>
            </div>
            <div className="rounded-xl bg-purple-50 p-3 text-purple-600">
              <Sparkles size={25} />
            </div>
          </div>
        </div>
      </div>

      {/* List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-slate-900">All Notifications</h2>
            <p className="mt-1 text-sm text-slate-500">
              {filteredNotifications.length} of {notifications.length}
              {stats.unread > 0 && ` · ${stats.unread} unread`}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative w-full sm:w-56">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search notifications..."
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:bg-white"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
            >
              <option value="">All types</option>
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {typeLabels[t]}
                </option>
              ))}
            </select>
            <select
              value={readFilter}
              onChange={(e) => setReadFilter(e.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
            >
              <option value="">All</option>
              <option value="unread">Unread</option>
              <option value="read">Read</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="animate-spin text-blue-600" size={35} />
            <p className="mt-4 text-sm text-slate-500">Loading notifications...</p>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-20 text-center">
            <div className="rounded-2xl bg-slate-100 p-5 text-slate-400">
              <Bell size={35} />
            </div>
            <h3 className="mt-5 font-semibold text-slate-800">
              {search || typeFilter || readFilter
                ? "No matching notifications"
                : "No notifications yet"}
            </h3>
            <p className="mt-2 max-w-sm text-sm text-slate-500">
              {search || typeFilter || readFilter
                ? "Try different filters or search terms."
                : "You're all caught up! New notifications will appear here."}
            </p>
            {!search && !typeFilter && !readFilter && (
              <button
                onClick={openCreateModal}
                className="mt-5 flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus size={17} />
                Create a Notification
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="w-8 px-4 py-4" />
                    <th className="px-4 py-4 font-semibold">Notification</th>
                    <th className="px-4 py-4 font-semibold">Type</th>
                    <th className="px-4 py-4 font-semibold">Date</th>
                    <th className="px-4 py-4 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredNotifications.map((notification) => {
                    const TypeIcon = typeIcons[notification.type] || Bell;
                    const unread = !notification.isRead;
                    return (
                      <tr
                        key={notification.id}
                        className={`transition hover:bg-slate-50 ${
                          unread ? "bg-blue-50/30" : ""
                        }`}
                      >
                        <td className="px-4 py-5">
                          {unread ? (
                            <span className="block h-2 w-2 rounded-full bg-blue-500" />
                          ) : (
                            <span className="block h-2 w-2 rounded-full bg-transparent" />
                          )}
                        </td>
                        <td className="px-4 py-5">
                          <div className="flex items-start gap-3">
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                                typeStyles[notification.type] ||
                                typeStyles.GENERAL
                              }`}
                            >
                              <TypeIcon size={16} />
                            </div>
                            <div className="min-w-0">
                              <p
                                className={`text-sm ${
                                  unread
                                    ? "font-semibold text-slate-900"
                                    : "font-medium text-slate-700"
                                }`}
                              >
                                {notification.title}
                              </p>
                              <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                                {notification.message}
                              </p>
                              {notification.link && (
                                <a
                                  href={notification.link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                                >
                                  Open link <ExternalLink size={11} />
                                </a>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-5">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${
                              typeStyles[notification.type] ||
                              typeStyles.GENERAL
                            }`}
                          >
                            {typeLabels[notification.type] || notification.type}
                          </span>
                        </td>
                        <td className="px-4 py-5">
                          <div className="text-sm text-slate-600">
                            {relativeTime(notification.createdAt)}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {formatDate(notification.createdAt)}
                          </div>
                        </td>
                        <td className="px-4 py-5">
                          <div className="flex justify-end gap-1">
                            <button
                              onClick={() => handleToggleRead(notification)}
                              disabled={togglingId === notification.id}
                              className={`rounded-lg p-2 transition disabled:opacity-50 ${
                                unread
                                  ? "text-blue-600 hover:bg-blue-50"
                                  : "text-slate-500 hover:bg-slate-100"
                              }`}
                              title={unread ? "Mark as read" : "Mark as unread"}
                            >
                              {togglingId === notification.id ? (
                                <Loader2
                                  size={16}
                                  className="animate-spin"
                                />
                              ) : unread ? (
                                <Check size={16} />
                              ) : (
                                <Circle size={16} />
                              )}
                            </button>
                            <button
                              onClick={() => openEditModal(notification)}
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-blue-50 hover:text-blue-600"
                              title="Edit"
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              onClick={() => handleDelete(notification)}
                              disabled={deletingId === notification.id}
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                              title="Delete"
                            >
                              {deletingId === notification.id ? (
                                <Loader2
                                  size={16}
                                  className="animate-spin"
                                />
                              ) : (
                                <Trash2 size={16} />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="grid gap-3 p-4 md:hidden">
              {filteredNotifications.map((notification) => {
                const TypeIcon = typeIcons[notification.type] || Bell;
                const unread = !notification.isRead;
                return (
                  <div
                    key={notification.id}
                    className={`rounded-xl border p-4 ${
                      unread
                        ? "border-blue-200 bg-blue-50/30"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          typeStyles[notification.type] || typeStyles.GENERAL
                        }`}
                      >
                        <TypeIcon size={16} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm ${
                            unread
                              ? "font-semibold text-slate-900"
                              : "font-medium text-slate-700"
                          }`}
                        >
                          {notification.title}
                        </p>
                        <p className="mt-1 line-clamp-3 text-xs text-slate-500">
                          {notification.message}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                              typeStyles[notification.type] ||
                              typeStyles.GENERAL
                            }`}
                          >
                            {typeLabels[notification.type] ||
                              notification.type}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {relativeTime(notification.createdAt)}
                          </span>
                          {notification.link && (
                            <a
                              href={notification.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600"
                            >
                              Open <ExternalLink size={10} />
                            </a>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        <button
                          onClick={() => handleToggleRead(notification)}
                          disabled={togglingId === notification.id}
                          className={`rounded-lg p-1.5 disabled:opacity-50 ${
                            unread
                              ? "text-blue-600 hover:bg-blue-100"
                              : "text-slate-500 hover:bg-slate-100"
                          }`}
                        >
                          {togglingId === notification.id ? (
                            <Loader2 size={15} className="animate-spin" />
                          ) : unread ? (
                            <Check size={15} />
                          ) : (
                            <Circle size={15} />
                          )}
                        </button>
                        <button
                          onClick={() => openEditModal(notification)}
                          className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-100"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          onClick={() => handleDelete(notification)}
                          disabled={deletingId === notification.id}
                          className="rounded-lg p-1.5 text-red-600 hover:bg-red-100 disabled:opacity-50"
                        >
                          {deletingId === notification.id ? (
                            <Loader2 size={15} className="animate-spin" />
                          ) : (
                            <Trash2 size={15} />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingNotification
                    ? "Edit Notification"
                    : "New Notification"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {editingNotification
                    ? "Update this notification's details."
                    : "Create a notification or reminder."}
                </p>
              </div>
              <button
                onClick={closeModal}
                disabled={saving}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                aria-label="Close modal"
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Title *
                </label>
                <input
                  required
                  maxLength={200}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Invoice paid"
                  className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Message *
                </label>
                <textarea
                  required
                  rows={4}
                  value={form.message}
                  onChange={(e) =>
                    setForm({ ...form, message: e.target.value })
                  }
                  placeholder="Describe what happened..."
                  className="w-full resize-none rounded-xl border border-slate-200 p-4 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Type
                  </label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
                  >
                    {TYPES.map((t) => (
                      <option key={t} value={t}>
                        {typeLabels[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Link (optional)
                  </label>
                  <input
                    type="url"
                    value={form.link}
                    onChange={(e) => setForm({ ...form, link: e.target.value })}
                    placeholder="https://..."
                    className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {error && (
                <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                  {error}
                </p>
              )}

              <div className="flex flex-col-reverse justify-end gap-3 border-t border-slate-100 pt-5 sm:flex-row">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving && <Loader2 size={17} className="animate-spin" />}
                  {saving
                    ? "Saving..."
                    : editingNotification
                    ? "Update Notification"
                    : "Create Notification"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}