"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  FileText,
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
  Send,
  CheckCircle2,
  XCircle,
} from "lucide-react";

interface Proposal {
  id: string;
  userId: string;
  clientId: string;
  projectId?: string | null;
  title: string;
  description?: string | null;
  amount: string;
  currency?: string | null;
  status: string;
  validUntil?: string | null;
  sentAt?: string | null;
  respondedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  clientName?: string | null;
  clientCompany?: string | null;
  projectTitle?: string | null;
}

interface ClientOption {
  id: string;
  name: string;
  company?: string | null;
}

interface ProjectOption {
  id: string;
  title: string;
  clientId?: string | null;
}

interface ProposalForm {
  title: string;
  description: string;
  clientId: string;
  projectId: string;
  amount: string;
  currency: string;
  status: string;
  validUntil: string;
}

const emptyForm: ProposalForm = {
  title: "",
  description: "",
  clientId: "",
  projectId: "",
  amount: "",
  currency: "USD",
  status: "DRAFT",
  validUntil: "",
};

const STATUSES = [
  "DRAFT",
  "SENT",
  "ACCEPTED",
  "REJECTED",
  "EXPIRED",
  "WITHDRAWN",
] as const;

const statusStyles: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700 border-slate-200",
  SENT: "bg-blue-50 text-blue-700 border-blue-200",
  ACCEPTED: "bg-green-50 text-green-700 border-green-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
  EXPIRED: "bg-amber-50 text-amber-700 border-amber-200",
  WITHDRAWN: "bg-purple-50 text-purple-700 border-purple-200",
};

const statusLabels: Record<string, string> = {
  DRAFT: "Draft",
  SENT: "Sent",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  EXPIRED: "Expired",
  WITHDRAWN: "Withdrawn",
};

const currencySymbols: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  NGN: "₦",
};

function formatAmount(
  amount: string | null | undefined,
  currency: string | null | undefined
): string {
  if (!amount) return "—";
  const currencyCode = currency || "USD";
  const symbol = currencySymbols[currencyCode] || currencyCode + " ";
  const num = Number(amount);
  if (!Number.isFinite(num)) return "—";
  return `${symbol}${num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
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

function toDateInputValue(date: string | null | undefined): string {
  if (!date) return "";
  try {
    return new Date(date).toISOString().slice(0, 10);
  } catch {
    return "";
  }
}

export default function ProposalsPage() {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [userId, setUserId] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProposal, setEditingProposal] = useState<Proposal | null>(null);

  const [form, setForm] = useState<ProposalForm>(emptyForm);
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

      const [proposalsRes, clientsRes, projectsRes] = await Promise.all([
        fetch(`/api/proposals?userId=${encodeURIComponent(currentUserId)}`, {
          cache: "no-store",
        }),
        fetch(`/api/clients?userId=${encodeURIComponent(currentUserId)}`, {
          cache: "no-store",
        }),
        fetch(`/api/projects?userId=${encodeURIComponent(currentUserId)}`, {
          cache: "no-store",
        }),
      ]);

      const proposalsData = await proposalsRes.json();
      const clientsData = await clientsRes.json();
      const projectsData = await projectsRes.json();

      if (!proposalsRes.ok || !proposalsData.success) {
        throw new Error(
          proposalsData.message || "Unable to retrieve proposals."
        );
      }

      setProposals(proposalsData.proposals || []);
      setClients(clientsRes.ok && clientsData.success ? clientsData.clients || [] : []);
      setProjects(projectsRes.ok && projectsData.success ? projectsData.projects || [] : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Filter projects by selected client (project must belong to same client)
  const availableProjects = useMemo(() => {
    if (!form.clientId) return [];
    return projects.filter((p) => !p.clientId || p.clientId === form.clientId);
  }, [projects, form.clientId]);

  const filteredProposals = useMemo(() => {
    const query = search.toLowerCase().trim();
    let result = proposals;

    if (statusFilter) {
      result = result.filter((p) => p.status === statusFilter);
    }

    if (query) {
      result = result.filter((p) =>
        [p.title, p.clientName, p.clientCompany, p.projectTitle, p.description].some(
          (v) => v?.toLowerCase().includes(query)
        )
      );
    }

    return result;
  }, [proposals, search, statusFilter]);

  const stats = useMemo(() => {
    const total = proposals.length;
    const sent = proposals.filter((p) => p.status === "SENT").length;
    const accepted = proposals.filter((p) => p.status === "ACCEPTED").length;
    const totalValue = proposals.reduce((sum, p) => {
      const n = Number(p.amount || 0);
      return sum + (Number.isFinite(n) ? n : 0);
    }, 0);
    return { total, sent, accepted, totalValue };
  }, [proposals]);

  const openCreateModal = () => {
    setEditingProposal(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  };

  const openEditModal = (proposal: Proposal) => {
    setEditingProposal(proposal);
    setForm({
      title: proposal.title || "",
      description: proposal.description || "",
      clientId: proposal.clientId || "",
      projectId: proposal.projectId || "",
      amount: proposal.amount ? String(proposal.amount) : "",
      currency: proposal.currency || "USD",
      status: proposal.status || "DRAFT",
      validUntil: toDateInputValue(proposal.validUntil),
    });
    setError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingProposal(null);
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
      setError("Proposal title is required.");
      return;
    }
    if (!form.clientId) {
      setError("Please select a client.");
      return;
    }
    if (form.amount.trim() === "" || Number(form.amount) < 0) {
      setError("Proposal amount must be a valid non-negative number.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
        userId,
        clientId: form.clientId,
        projectId: form.projectId || null,
        title: form.title.trim(),
        description: form.description.trim() || null,
        amount: Number(form.amount),
        currency: form.currency || "USD",
        status: form.status,
        validUntil: form.validUntil || null,
      };

      const isEditing = Boolean(editingProposal);
      const response = await fetch(
        isEditing ? `/api/proposals/${editingProposal!.id}` : "/api/proposals",
        {
          method: isEditing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to save proposal.");
      }

      setModalOpen(false);
      setEditingProposal(null);
      setForm(emptyForm);
      setSuccess(
        isEditing
          ? "Proposal updated successfully."
          : "Proposal created successfully."
      );

      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (proposal: Proposal) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${proposal.title}"?`
    );
    if (!confirmed) return;

    try {
      setDeletingId(proposal.id);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/proposals/${proposal.id}?userId=${encodeURIComponent(userId)}`,
        { method: "DELETE" }
      );
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to delete proposal.");
      }

      setProposals((prev) => prev.filter((item) => item.id !== proposal.id));
      setSuccess("Proposal deleted successfully.");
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
            Proposals
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create, send, and track proposals for your clients.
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
            Add Proposal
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
              <p className="text-sm font-medium text-slate-500">Total Proposals</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.total}
              </h2>
            </div>
            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <FileText size={25} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Sent</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.sent}
              </h2>
            </div>
            <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
              <Send size={25} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Accepted</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.accepted}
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
              <p className="text-sm font-medium text-slate-500">Total Value</p>
              <h2 className="mt-2 text-2xl font-bold text-slate-900">
                {loading
                  ? "—"
                  : `$${stats.totalValue.toLocaleString(undefined, {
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

      {/* List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-slate-900">Proposal Directory</h2>
            <p className="mt-1 text-sm text-slate-500">
              {filteredProposals.length} of {proposals.length} proposals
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
                placeholder="Search proposals..."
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
            <p className="mt-4 text-sm text-slate-500">Loading your proposals...</p>
          </div>
        ) : filteredProposals.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-20 text-center">
            <div className="rounded-2xl bg-slate-100 p-5 text-slate-400">
              <FileText size={35} />
            </div>
            <h3 className="mt-5 font-semibold text-slate-800">
              {search || statusFilter ? "No matching proposals" : "No proposals yet"}
            </h3>
            <p className="mt-2 max-w-sm text-sm text-slate-500">
              {search || statusFilter
                ? "Try different search terms or filters."
                : "Start winning work by creating your first proposal."}
            </p>
            {!search && !statusFilter && (
              <button
                onClick={openCreateModal}
                className="mt-5 flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus size={17} />
                Add Your First Proposal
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
                    <th className="px-6 py-4 font-semibold">Proposal</th>
                    <th className="px-6 py-4 font-semibold">Status</th>
                    <th className="px-6 py-4 font-semibold">Amount</th>
                    <th className="px-6 py-4 font-semibold">Valid Until</th>
                    <th className="px-6 py-4 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProposals.map((proposal) => (
                    <tr key={proposal.id} className="transition hover:bg-slate-50">
                      <td className="px-6 py-5">
                        <p className="text-sm font-semibold text-slate-800">
                          {proposal.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {proposal.clientName || "—"}
                          {proposal.clientCompany ? ` · ${proposal.clientCompany}` : ""}
                          {proposal.projectTitle ? ` · ${proposal.projectTitle}` : ""}
                        </p>
                      </td>
                      <td className="px-6 py-5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                            statusStyles[proposal.status] || statusStyles.DRAFT
                          }`}
                        >
                          {statusLabels[proposal.status] || proposal.status}
                        </span>
                      </td>
                      <td className="px-6 py-5 text-sm text-slate-600">
                        {formatAmount(proposal.amount, proposal.currency)}
                      </td>
                      <td className="px-6 py-5 text-sm text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar size={14} className="text-slate-400" />
                          {formatDate(proposal.validUntil)}
                        </span>
                      </td>
                      <td className="px-6 py-5">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => openEditModal(proposal)}
                            className="rounded-lg p-2 text-slate-500 transition hover:bg-blue-50 hover:text-blue-600"
                            title="Edit proposal"
                            aria-label={`Edit ${proposal.title}`}
                          >
                            <Pencil size={17} />
                          </button>
                          <button
                            onClick={() => handleDelete(proposal)}
                            disabled={deletingId === proposal.id}
                            className="rounded-lg p-2 text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                            title="Delete proposal"
                            aria-label={`Delete ${proposal.title}`}
                          >
                            {deletingId === proposal.id ? (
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
              {filteredProposals.map((proposal) => (
                <div
                  key={proposal.id}
                  className="rounded-xl border border-slate-200 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-800">
                        {proposal.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {proposal.clientName || "—"}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        onClick={() => openEditModal(proposal)}
                        className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                        aria-label={`Edit ${proposal.title}`}
                      >
                        <Pencil size={17} />
                      </button>
                      <button
                        onClick={() => handleDelete(proposal)}
                        disabled={deletingId === proposal.id}
                        className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
                        aria-label={`Delete ${proposal.title}`}
                      >
                        {deletingId === proposal.id ? (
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
                        statusStyles[proposal.status] || statusStyles.DRAFT
                      }`}
                    >
                      {statusLabels[proposal.status] || proposal.status}
                    </span>
                    <span className="text-slate-500">
                      {formatAmount(proposal.amount, proposal.currency)}
                    </span>
                    <span className="flex items-center gap-1 text-slate-500">
                      <Calendar size={12} />
                      {formatDate(proposal.validUntil)}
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
                  {editingProposal ? "Edit Proposal" : "Add New Proposal"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {editingProposal
                    ? "Update this proposal's details."
                    : "Enter the details of your new proposal."}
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
                  Proposal Title *
                </label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Website Redesign Proposal"
                  className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Description
                </label>
                <textarea
                  rows={4}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Describe the scope of this proposal..."
                  className="w-full resize-none rounded-xl border border-slate-200 p-4 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Client *
                  </label>
                  <select
                    required
                    value={form.clientId}
                    onChange={(e) =>
                      setForm({ ...form, clientId: e.target.value, projectId: "" })
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="">Select a client</option>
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
                    Project (optional)
                  </label>
                  <select
                    value={form.projectId}
                    onChange={(e) =>
                      setForm({ ...form, projectId: e.target.value })
                    }
                    disabled={!form.clientId}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    <option value="">No project</option>
                    {availableProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Amount *
                  </label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) =>
                      setForm({ ...form, amount: e.target.value })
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
                    Valid Until
                  </label>
                  <input
                    type="date"
                    value={form.validUntil}
                    onChange={(e) =>
                      setForm({ ...form, validUntil: e.target.value })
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
                    : editingProposal
                    ? "Update Proposal"
                    : "Create Proposal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}