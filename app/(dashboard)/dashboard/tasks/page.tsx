"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  CheckSquare,
  Search,
  Plus,
  Pencil,
  Trash2,
  X,
  Loader2,
  RefreshCw,
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Circle,
  PlayCircle,
  Check,
  RotateCcw,
} from "lucide-react";

interface Task {
  id: string;
  userId: string;
  projectId: string;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  dueDate?: string | null;
  completedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  projectName?: string | null;
}

interface ProjectOption {
  id: string;
  title: string;
}

interface TaskForm {
  projectId: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  dueDate: string;
}

const emptyForm: TaskForm = {
  projectId: "",
  title: "",
  description: "",
  status: "TODO",
  priority: "MEDIUM",
  dueDate: "",
};

const STATUSES = ["TODO", "IN_PROGRESS", "COMPLETED"] as const;
const PRIORITIES = ["LOW", "MEDIUM", "HIGH"] as const;

const statusStyles: Record<string, string> = {
  TODO: "bg-slate-100 text-slate-700 border-slate-200",
  IN_PROGRESS: "bg-blue-50 text-blue-700 border-blue-200",
  COMPLETED: "bg-green-50 text-green-700 border-green-200",
};

const statusLabels: Record<string, string> = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
};

const statusIcons: Record<string, typeof Circle> = {
  TODO: Circle,
  IN_PROGRESS: PlayCircle,
  COMPLETED: CheckCircle2,
};

const priorityStyles: Record<string, string> = {
  LOW: "bg-slate-50 text-slate-600 border-slate-200",
  MEDIUM: "bg-amber-50 text-amber-700 border-amber-200",
  HIGH: "bg-red-50 text-red-700 border-red-200",
};

const priorityLabels: Record<string, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
};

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

function toDateInputValue(date: string | null | undefined): string {
  if (!date) return "";
  try {
    return new Date(date).toISOString().slice(0, 10);
  } catch {
    return "";
  }
}

// Relative label like "in 3 days", "today", "2 days ago"
function relativeDays(date: string | null | undefined): string {
  if (!date) return "";
  try {
    const d = new Date(date);
    if (Number.isNaN(d.getTime())) return "";
    const now = new Date();
    const msPerDay = 1000 * 60 * 60 * 24;
    const diff = Math.round(
      (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) -
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) /
        msPerDay
    );
    if (diff === 0) return "Today";
    if (diff === 1) return "Tomorrow";
    if (diff === -1) return "Yesterday";
    if (diff > 0) return `In ${diff} days`;
    return `${Math.abs(diff)} days ago`;
  } catch {
    return "";
  }
}

function isOverdue(task: Task): boolean {
  if (!task.dueDate) return false;
  if (task.status === "COMPLETED") return false;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const today = new Date();
  return (
    due.getTime() <
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  );
}

export default function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [userId, setUserId] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [priorityFilter, setPriorityFilter] = useState<string>("");
  const [projectFilter, setProjectFilter] = useState<string>("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const [form, setForm] = useState<TaskForm>(emptyForm);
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

      const [tasksRes, projectsRes] = await Promise.all([
        fetch(`/api/tasks?userId=${encodeURIComponent(currentUserId)}`, {
          cache: "no-store",
        }),
        fetch(`/api/projects?userId=${encodeURIComponent(currentUserId)}`, {
          cache: "no-store",
        }),
      ]);

      const tasksData = await tasksRes.json();
      const projectsData = await projectsRes.json();

      if (!tasksRes.ok || !tasksData.success) {
        throw new Error(tasksData.message || "Unable to retrieve tasks.");
      }

      setTasks(tasksData.tasks || []);
      setProjects(
        projectsRes.ok && projectsData.success
          ? projectsData.projects || []
          : []
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredTasks = useMemo(() => {
    const query = search.toLowerCase().trim();
    let result = tasks;

    if (statusFilter) result = result.filter((t) => t.status === statusFilter);
    if (priorityFilter)
      result = result.filter((t) => t.priority === priorityFilter);
    if (projectFilter)
      result = result.filter((t) => t.projectId === projectFilter);

    if (query) {
      result = result.filter((t) =>
        [t.title, t.description, t.projectName].some((v) =>
          v?.toLowerCase().includes(query)
        )
      );
    }

    return result;
  }, [tasks, search, statusFilter, priorityFilter, projectFilter]);

  const stats = useMemo(() => {
    const total = tasks.length;
    const todo = tasks.filter((t) => t.status === "TODO").length;
    const inProgress = tasks.filter((t) => t.status === "IN_PROGRESS").length;
    const completed = tasks.filter((t) => t.status === "COMPLETED").length;
    return { total, todo, inProgress, completed };
  }, [tasks]);

  const openCreateModal = () => {
    setEditingTask(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  };

  const openEditModal = (task: Task) => {
    setEditingTask(task);
    setForm({
      projectId: task.projectId || "",
      title: task.title || "",
      description: task.description || "",
      status: task.status || "TODO",
      priority: task.priority || "MEDIUM",
      dueDate: toDateInputValue(task.dueDate),
    });
    setError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingTask(null);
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
      setError("Task title is required.");
      return;
    }
    if (!form.projectId) {
      setError("Please select a project.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const isEditing = Boolean(editingTask);

      // PATCH accepts partial updates. For POST, all fields are sent.
      // For PATCH, we send everything so the server just re-applies the same values.
      const payload = {
        userId,
        projectId: form.projectId,
        title: form.title.trim(),
        description: form.description.trim() || null,
        status: form.status,
        priority: form.priority,
        dueDate: form.dueDate || null,
      };

      const response = await fetch(
        isEditing ? `/api/tasks/${editingTask!.id}` : "/api/tasks",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to save task.");
      }

      setModalOpen(false);
      setEditingTask(null);
      setForm(emptyForm);
      setSuccess(
        isEditing ? "Task updated successfully." : "Task created successfully."
      );

      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  // Quick toggle: PATCH { userId, status }
  const handleToggleComplete = async (task: Task) => {
    const nextStatus = task.status === "COMPLETED" ? "IN_PROGRESS" : "COMPLETED";

    try {
      setTogglingId(task.id);
      setError("");
      setSuccess("");

      const response = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, status: nextStatus }),
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to update task.");
      }

      // Update the row locally so the UI is instant
      setTasks((prev) =>
        prev.map((t) =>
          t.id === task.id
            ? { ...t, status: nextStatus, completedAt: nextStatus === "COMPLETED" ? new Date().toISOString() : null }
            : t
        )
      );
      setSuccess(
        nextStatus === "COMPLETED" ? "Task completed!" : "Task reopened."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (task: Task) => {
    const confirmed = window.confirm(
      `Delete task "${task.title}"? This cannot be undone.`
    );
    if (!confirmed) return;

    try {
      setDeletingId(task.id);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/tasks/${task.id}?userId=${encodeURIComponent(userId)}`,
        { method: "DELETE" }
      );
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to delete task.");
      }

      setTasks((prev) => prev.filter((item) => item.id !== task.id));
      setSuccess("Task deleted successfully.");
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
            Tasks
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track your workload and stay on top of every project task.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={17} />
            Refresh
          </button>
          <button
            onClick={openCreateModal}
            className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700"
          >
            <Plus size={18} />
            Add Task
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
              <p className="text-sm font-medium text-slate-500">Total Tasks</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.total}
              </h2>
            </div>
            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <CheckSquare size={25} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">To Do</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.todo}
              </h2>
            </div>
            <div className="rounded-xl bg-slate-100 p-3 text-slate-600">
              <Circle size={25} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">In Progress</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.inProgress}
              </h2>
            </div>
            <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
              <Clock size={25} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Completed</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.completed}
              </h2>
            </div>
            <div className="rounded-xl bg-green-50 p-3 text-green-600">
              <CheckCircle2 size={25} />
            </div>
          </div>
        </div>
      </div>

      {/* Task list */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-slate-900">Task Board</h2>
            <p className="mt-1 text-sm text-slate-500">
              {filteredTasks.length} of {tasks.length} tasks
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative w-full sm:w-56">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tasks..."
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:bg-white"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
            >
              <option value="">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {statusLabels[s]}
                </option>
              ))}
            </select>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
            >
              <option value="">All priorities</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {priorityLabels[p]}
                </option>
              ))}
            </select>
            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
            >
              <option value="">All projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="animate-spin text-blue-600" size={35} />
            <p className="mt-4 text-sm text-slate-500">Loading your tasks...</p>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-20 text-center">
            <div className="rounded-2xl bg-slate-100 p-5 text-slate-400">
              <CheckSquare size={35} />
            </div>
            <h3 className="mt-5 font-semibold text-slate-800">
              {search || statusFilter || priorityFilter || projectFilter
                ? "No matching tasks"
                : "No tasks yet"}
            </h3>
            <p className="mt-2 max-w-sm text-sm text-slate-500">
              {search || statusFilter || priorityFilter || projectFilter
                ? "Try different filters or search terms."
                : "Break your projects into actionable tasks to stay organized."}
            </p>
            {!search && !statusFilter && !priorityFilter && !projectFilter && (
              <button
                onClick={openCreateModal}
                className="mt-5 flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus size={17} />
                Add Your First Task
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
                    <th className="w-12 px-4 py-4 font-semibold">Done</th>
                    <th className="px-6 py-4 font-semibold">Task</th>
                    <th className="px-6 py-4 font-semibold">Priority</th>
                    <th className="px-6 py-4 font-semibold">Status</th>
                    <th className="px-6 py-4 font-semibold">Due</th>
                    <th className="px-6 py-4 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTasks.map((task) => {
                    const StatusIcon = statusIcons[task.status] || Circle;
                    const overdue = isOverdue(task);
                    const done = task.status === "COMPLETED";
                    return (
                      <tr
                        key={task.id}
                        className="transition hover:bg-slate-50"
                      >
                        <td className="px-4 py-5">
                          <button
                            onClick={() => handleToggleComplete(task)}
                            disabled={togglingId === task.id}
                            className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition ${
                              done
                                ? "border-green-500 bg-green-500 text-white"
                                : "border-slate-300 text-transparent hover:border-blue-500"
                            } disabled:opacity-50`}
                            title={done ? "Mark as in progress" : "Mark as complete"}
                          >
                            {togglingId === task.id ? (
                              <Loader2 size={14} className="animate-spin text-slate-500" />
                            ) : done ? (
                              <Check size={16} />
                            ) : (
                              <Check size={16} />
                            )}
                          </button>
                        </td>
                        <td className="px-6 py-5">
                          <p
                            className={`text-sm font-semibold ${
                              done ? "text-slate-400 line-through" : "text-slate-800"
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {task.projectName || "—"}
                            {task.description
                              ? ` · ${task.description.slice(0, 60)}${
                                  task.description.length > 60 ? "…" : ""
                                }`
                              : ""}
                          </p>
                        </td>
                        <td className="px-6 py-5">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${
                              priorityStyles[task.priority] || priorityStyles.MEDIUM
                            }`}
                          >
                            {priorityLabels[task.priority] || task.priority}
                          </span>
                        </td>
                        <td className="px-6 py-5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                              statusStyles[task.status] || statusStyles.TODO
                            }`}
                          >
                            <StatusIcon size={12} />
                            {statusLabels[task.status] || task.status}
                          </span>
                        </td>
                        <td className="px-6 py-5 text-sm">
                          <span
                            className={`inline-flex flex-col ${
                              overdue ? "text-red-600" : "text-slate-600"
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 text-xs">
                              <Calendar size={12} />
                              {relativeDays(task.dueDate) || "No due date"}
                            </span>
                            {task.dueDate && (
                              <span className="mt-0.5 text-[11px] text-slate-400">
                                {formatDate(task.dueDate)}
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="px-6 py-5">
                          <div className="flex justify-end gap-1">
                            <button
                              onClick={() => handleToggleComplete(task)}
                              disabled={togglingId === task.id}
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                              title={done ? "Reopen task" : "Mark complete"}
                            >
                              {done ? (
                                <RotateCcw size={16} />
                              ) : (
                                <CheckCircle2 size={16} />
                              )}
                            </button>
                            <button
                              onClick={() => openEditModal(task)}
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-blue-50 hover:text-blue-600"
                              title="Edit task"
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              onClick={() => handleDelete(task)}
                              disabled={deletingId === task.id}
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                              title="Delete task"
                            >
                              {deletingId === task.id ? (
                                <Loader2 size={16} className="animate-spin" />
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
              {filteredTasks.map((task) => {
                const StatusIcon = statusIcons[task.status] || Circle;
                const overdue = isOverdue(task);
                const done = task.status === "COMPLETED";
                return (
                  <div
                    key={task.id}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        onClick={() => handleToggleComplete(task)}
                        disabled={togglingId === task.id}
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition ${
                          done
                            ? "border-green-500 bg-green-500 text-white"
                            : "border-slate-300 text-transparent"
                        } disabled:opacity-50`}
                      >
                        {togglingId === task.id ? (
                          <Loader2 size={12} className="animate-spin text-slate-500" />
                        ) : (
                          <Check size={14} />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-sm font-semibold ${
                            done ? "text-slate-400 line-through" : "text-slate-800"
                          }`}
                        >
                          {task.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {task.projectName || "—"}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button
                          onClick={() => openEditModal(task)}
                          className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          onClick={() => handleDelete(task)}
                          disabled={deletingId === task.id}
                          className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          {deletingId === task.id ? (
                            <Loader2 size={15} className="animate-spin" />
                          ) : (
                            <Trash2 size={15} />
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 font-medium ${
                          priorityStyles[task.priority] || priorityStyles.MEDIUM
                        }`}
                      >
                        {priorityLabels[task.priority] || task.priority}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium ${
                          statusStyles[task.status] || statusStyles.TODO
                        }`}
                      >
                        <StatusIcon size={11} />
                        {statusLabels[task.status] || task.status}
                      </span>
                      {task.dueDate && (
                        <span
                          className={`inline-flex items-center gap-1 ${
                            overdue ? "text-red-600" : "text-slate-500"
                          }`}
                        >
                          <Calendar size={11} />
                          {relativeDays(task.dueDate)}
                        </span>
                      )}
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
                  {editingTask ? "Edit Task" : "New Task"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {editingTask
                    ? "Update this task's details."
                    : "Break down your project into actionable tasks."}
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
                  placeholder="e.g. Design homepage mockup"
                  className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Optional details about this task..."
                  className="w-full resize-none rounded-xl border border-slate-200 p-4 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Project *
                  </label>
                  <select
                    required
                    value={form.projectId}
                    onChange={(e) =>
                      setForm({ ...form, projectId: e.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="">Select a project</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) =>
                      setForm({ ...form, dueDate: e.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {statusLabels[s]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Priority
                  </label>
                  <select
                    value={form.priority}
                    onChange={(e) =>
                      setForm({ ...form, priority: e.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {priorityLabels[p]}
                      </option>
                    ))}
                  </select>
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
                    : editingTask
                    ? "Update Task"
                    : "Create Task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}