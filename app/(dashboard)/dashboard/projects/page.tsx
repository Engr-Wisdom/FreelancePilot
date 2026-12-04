"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  FolderKanban,
  Search,
  Plus,
  Pencil,
  Trash2,
  X,
  Loader2,
  RefreshCw,
  AlertCircle,
  Calendar,
  Wallet,
  CheckCircle2,
  Clock,
  XCircle,
} from "lucide-react";

interface Project {
  id: string;
  userId: string;
  clientId?: string | null;
  title: string;
  description?: string | null;
  status: string;
  budget?: string | null;
  currency?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  completedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  clientName?: string | null;
  clientCompany?: string | null;
}

interface ClientOption {
  id: string;
  name: string;
  company?: string | null;
}

interface ProjectForm {
  title: string;
  description: string;
  clientId: string;
  status: string;
  budget: string;
  currency: string;
  startDate: string;
  dueDate: string;
}

const emptyForm: ProjectForm = {
  title: "",
  description: "",
  clientId: "",
  status: "OPEN",
  budget: "",
  currency: "USD",
  startDate: "",
  dueDate: "",
};

const STATUSES = ["OPEN", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;

const statusStyles: Record<string, string> = {
  OPEN: "bg-slate-100 text-slate-700 border-slate-200",
  IN_PROGRESS: "bg-blue-50 text-blue-700 border-blue-200",
  COMPLETED: "bg-green-50 text-green-700 border-green-200",
  CANCELLED: "bg-red-50 text-red-700 border-red-200",
};

const statusLabels: Record<string, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const currencySymbols: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  NGN: "₦",
};

function formatBudget(budget: string | null | undefined, currency: string | null | undefined): string {
  if (!budget) return "—";
  const currencyCode = currency || "USD";
  const symbol = currencySymbols[currencyCode] || currencyCode + " ";
  const num = Number(budget);
  if (!Number.isFinite(num)) return "—";
  return `${symbol}${num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(date: string | null | undefined): string {
  if (!date) return "—";
  try {
    const d = new Date(date);
    return d.toLocaleDateString(undefined, {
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

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [userId, setUserId] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const [form, setForm] = useState<ProjectForm>(emptyForm);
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

      if (!profileResponse.ok || !profileData.success || !profileData.user?.id) {
        throw new Error(
          profileData.message || "Unable to retrieve your account."
        );
      }

      const currentUserId = profileData.user.id;
      setUserId(currentUserId);

      const [projectsRes, clientsRes] = await Promise.all([
        fetch(`/api/projects?userId=${encodeURIComponent(currentUserId)}`, {
          cache: "no-store",
        }),
        fetch(`/api/clients?userId=${encodeURIComponent(currentUserId)}`, {
          cache: "no-store",
        }),
      ]);

      const projectsData = await projectsRes.json();
      const clientsData = await clientsRes.json();

      if (!projectsRes.ok || !projectsData.success) {
        throw new Error(projectsData.message || "Unable to retrieve projects.");
      }

      setProjects(projectsData.projects || []);

      if (clientsRes.ok && clientsData.success) {
        setClients(clientsData.clients || []);
      } else {
        setClients([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredProjects = useMemo(() => {
    const query = search.toLowerCase().trim();
    let result = projects;

    if (statusFilter) {
      result = result.filter((p) => p.status === statusFilter);
    }

    if (query) {
      result = result.filter((p) =>
        [p.title, p.clientName, p.clientCompany, p.description].some((v) =>
          v?.toLowerCase().includes(query)
        )
      );
    }

    return result;
  }, [projects, search, statusFilter]);

  const stats = useMemo(() => {
    const total = projects.length;
    const active = projects.filter(
      (p) => p.status === "OPEN" || p.status === "IN_PROGRESS"
    ).length;
    const completed = projects.filter((p) => p.status === "COMPLETED").length;
    const totalBudget = projects.reduce((sum, p) => {
      const n = Number(p.budget || 0);
      return sum + (Number.isFinite(n) ? n : 0);
    }, 0);
    return { total, active, completed, totalBudget };
  }, [projects]);

  const openCreateModal = () => {
    setEditingProject(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  };

  const openEditModal = (project: Project) => {
    setEditingProject(project);
    setForm({
      title: project.title || "",
      description: project.description || "",
      clientId: project.clientId || "",
      status: project.status || "OPEN",
      budget: project.budget ? String(project.budget) : "",
      currency: project.currency || "USD",
      startDate: toDateInputValue(project.startDate),
      dueDate: toDateInputValue(project.dueDate),
    });
    setError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingProject(null);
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
      setError("Project title is required.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
        userId,
        title: form.title.trim(),
        description: form.description.trim() || null,
        clientId: form.clientId || null,
        status: form.status,
        budget: form.budget.trim() === "" ? null : Number(form.budget),
        currency: form.currency || "USD",
        startDate: form.startDate || null,
        dueDate: form.dueDate || null,
      };

      const isEditing = Boolean(editingProject);

      const response = await fetch(
        isEditing ? `/api/projects/${editingProject!.id}` : "/api/projects",
        {
          method: isEditing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to save project.");
      }

      setModalOpen(false);
      setEditingProject(null);
      setForm(emptyForm);

      setSuccess(
        isEditing ? "Project updated successfully." : "Project created successfully."
      );

      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (project: Project) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${project.title}"?`
    );
    if (!confirmed) return;

    try {
      setDeletingId(project.id);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/projects/${project.id}?userId=${encodeURIComponent(userId)}`,
        { method: "DELETE" }
      );
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to delete project.");
      }

      setProjects((prev) => prev.filter((item) => item.id !== project.id));
      setSuccess("Project deleted successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Projects
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Plan, track, and manage all of your freelance projects.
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
            Add Project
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
              <p className="text-sm font-medium text-slate-500">Total Projects</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.total}
              </h2>
            </div>
            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <FolderKanban size={25} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Active</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.active}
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

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Total Budget</p>
              <h2 className="mt-2 text-2xl font-bold text-slate-900">
                {loading
                  ? "—"
                  : `$${stats.totalBudget.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}`}
              </h2>
            </div>
            <div className="rounded-xl bg-purple-50 p-3 text-purple-600">
              <Wallet size={25} />
            </div>
          </div>
        </div>
      </div>

      {/* Project List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-slate-900">Project Directory</h2>
            <p className="mt-1 text-sm text-slate-500">
              {filteredProjects.length} of {projects.length} projects
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative w-full sm:w-64">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search projects..."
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
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="animate-spin text-blue-600" size={35} />
            <p className="mt-4 text-sm text-slate-500">Loading your projects...</p>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-20 text-center">
            <div className="rounded-2xl bg-slate-100 p-5 text-slate-400">
              <FolderKanban size={35} />
            </div>
            <h3 className="mt-5 font-semibold text-slate-800">
              {search || statusFilter
                ? "No matching projects"
                : "No projects yet"}
            </h3>
            <p className="mt-2 max-w-sm text-sm text-slate-500">
              {search || statusFilter
                ? "Try different search terms or filters."
                : "Start organizing your work by creating your first project."}
            </p>
            {!search && !statusFilter && (
              <button
                onClick={openCreateModal}
                className="mt-5 flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus size={17} />
                Add Your First Project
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
                    <th className="px-6 py-4 font-semibold">Project</th>
                    <th className="px-6 py-4 font-semibold">Status</th>
                    <th className="px-6 py-4 font-semibold">Budget</th>
                    <th className="px-6 py-4 font-semibold">Due Date</th>
                    <th className="px-6 py-4 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProjects.map((project) => (
                    <tr key={project.id} className="transition hover:bg-slate-50">
                      <td className="px-6 py-5">
                        <div>
                          <p className="text-sm font-semibold text-slate-800">
                            {project.title}
                          </p>
                          {project.clientName ? (
                            <p className="mt-1 text-xs text-slate-500">
                              {project.clientName}
                              {project.clientCompany
                                ? ` · ${project.clientCompany}`
                                : ""}
                            </p>
                          ) : (
                            <p className="mt-1 text-xs text-slate-400 italic">
                              No client
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                            statusStyles[project.status] || statusStyles.OPEN
                          }`}
                        >
                          {statusLabels[project.status] || project.status}
                        </span>
                      </td>
                      <td className="px-6 py-5 text-sm text-slate-600">
                        {formatBudget(project.budget, project.currency)}
                      </td>
                      <td className="px-6 py-5 text-sm text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar size={14} className="text-slate-400" />
                          {formatDate(project.dueDate)}
                        </span>
                      </td>
                      <td className="px-6 py-5">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => openEditModal(project)}
                            className="rounded-lg p-2 text-slate-500 transition hover:bg-blue-50 hover:text-blue-600"
                            title="Edit project"
                            aria-label={`Edit ${project.title}`}
                          >
                            <Pencil size={17} />
                          </button>
                          <button
                            onClick={() => handleDelete(project)}
                            disabled={deletingId === project.id}
                            className="rounded-lg p-2 text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                            title="Delete project"
                            aria-label={`Delete ${project.title}`}
                          >
                            {deletingId === project.id ? (
                              <Loader2 size={17} className="animate-spin" />
                            ) : (
                              <Trash2 size={17} />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="grid gap-3 p-4 md:hidden">
              {filteredProjects.map((project) => (
                <div
                  key={project.id}
                  className="rounded-xl border border-slate-200 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-800">
                        {project.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {project.clientName || "No client"}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        onClick={() => openEditModal(project)}
                        className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                        aria-label={`Edit ${project.title}`}
                      >
                        <Pencil size={17} />
                      </button>
                      <button
                        onClick={() => handleDelete(project)}
                        disabled={deletingId === project.id}
                        className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
                        aria-label={`Delete ${project.title}`}
                      >
                        {deletingId === project.id ? (
                          <Loader2 size={17} className="animate-spin" />
                        ) : (
                          <Trash2 size={17} />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-1 font-medium ${
                        statusStyles[project.status] || statusStyles.OPEN
                      }`}
                    >
                      {statusLabels[project.status] || project.status}
                    </span>
                    <span className="text-slate-500">
                      {formatBudget(project.budget, project.currency)}
                    </span>
                    <span className="flex items-center gap-1 text-slate-500">
                      <Calendar size={12} />
                      {formatDate(project.dueDate)}
                    </span>
                  </div>
                </div>
              ))}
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
                  {editingProject ? "Edit Project" : "Add New Project"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {editingProject
                    ? "Update your project's details."
                    : "Enter the details of your new project."}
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
                  Project Title *
                </label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Website Redesign"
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
                  placeholder="What is this project about?"
                  className="w-full resize-none rounded-xl border border-slate-200 p-4 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Client
                  </label>
                  <select
                    value={form.clientId}
                    onChange={(e) =>
                      setForm({ ...form, clientId: e.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="">No client (internal)</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.company ? ` (${c.company})` : ""}
                      </option>
                    ))}
                  </select>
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
                    Budget
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.budget}
                    onChange={(e) =>
                      setForm({ ...form, budget: e.target.value })
                    }
                    placeholder="0.00"
                    className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Currency
                  </label>
                  <select
                    value={form.currency}
                    onChange={(e) =>
                      setForm({ ...form, currency: e.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="USD">USD — US Dollar</option>
                    <option value="EUR">EUR — Euro</option>
                    <option value="GBP">GBP — British Pound</option>
                    <option value="NGN">NGN — Nigerian Naira</option>
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) =>
                      setForm({ ...form, startDate: e.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                  />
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
                    : editingProject
                    ? "Update Project"
                    : "Create Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}