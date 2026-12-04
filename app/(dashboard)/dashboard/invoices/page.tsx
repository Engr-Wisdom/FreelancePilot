"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  Receipt,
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
  FileText,
  Hash,
} from "lucide-react";

interface Invoice {
  id: string;
  userId: string;
  clientId: string;
  projectId?: string | null;
  invoiceNumber: string;
  title: string;
  description?: string | null;
  subtotal: string;
  taxAmount: string;
  totalAmount: string;
  currency?: string | null;
  status: string;
  issueDate: string;
  dueDate?: string | null;
  paidAt?: string | null;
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

interface InvoiceForm {
  invoiceNumber: string;
  title: string;
  description: string;
  clientId: string;
  projectId: string;
  status: string;
  issueDate: string;
  dueDate: string;
  subtotal: string;
  taxAmount: string;
  currency: string;
}

const today = () => new Date().toISOString().slice(0, 10);

const emptyForm: InvoiceForm = {
  invoiceNumber: "",
  title: "",
  description: "",
  clientId: "",
  projectId: "",
  status: "DRAFT",
  issueDate: today(),
  dueDate: "",
  subtotal: "",
  taxAmount: "0",
  currency: "USD",
};

const STATUSES = [
  "DRAFT",
  "SENT",
  "PARTIALLY_PAID",
  "PAID",
  "OVERDUE",
  "CANCELLED",
] as const;

const statusStyles: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700 border-slate-200",
  SENT: "bg-blue-50 text-blue-700 border-blue-200",
  PARTIALLY_PAID: "bg-amber-50 text-amber-700 border-amber-200",
  PAID: "bg-green-50 text-green-700 border-green-200",
  OVERDUE: "bg-red-50 text-red-700 border-red-200",
  CANCELLED: "bg-slate-100 text-slate-500 border-slate-200",
};

const statusLabels: Record<string, string> = {
  DRAFT: "Draft",
  SENT: "Sent",
  PARTIALLY_PAID: "Partially Paid",
  PAID: "Paid",
  OVERDUE: "Overdue",
  CANCELLED: "Cancelled",
};

const currencySymbols: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  NGN: "₦",
};

function formatMoney(
  amount: string | null | undefined,
  currency: string | null | undefined
): string {
  if (!amount) return "—";
  const code = currency || "USD";
  const symbol = currencySymbols[code] || code + " ";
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

function generateInvoiceNumber(): string {
  const now = new Date();
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const rand = Math.floor(Math.random() * 9000) + 1000;
  return `INV-${ymd}-${rand}`;
}

function isOverdue(invoice: Invoice): boolean {
  if (!invoice.dueDate) return false;
  if (invoice.status === "PAID" || invoice.status === "CANCELLED") return false;
  const due = new Date(invoice.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  return due.getTime() < Date.now();
}

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [userId, setUserId] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);

  const [form, setForm] = useState<InvoiceForm>(emptyForm);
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

      // NOTE: /api/invoices uses ?freelancerId=, not ?userId=
      // /api/clients and /api/projects use ?userId=
      const [invoicesRes, clientsRes, projectsRes] = await Promise.all([
        fetch(
          `/api/invoices?freelancerId=${encodeURIComponent(currentUserId)}`,
          { cache: "no-store" }
        ),
        fetch(`/api/clients?userId=${encodeURIComponent(currentUserId)}`, {
          cache: "no-store",
        }),
        fetch(`/api/projects?userId=${encodeURIComponent(currentUserId)}`, {
          cache: "no-store",
        }),
      ]);

      const invoicesData = await invoicesRes.json();
      const clientsData = await clientsRes.json();
      const projectsData = await projectsRes.json();

      if (!invoicesRes.ok || !invoicesData.success) {
        throw new Error(
          invoicesData.message || "Unable to retrieve invoices."
        );
      }

      setInvoices(invoicesData.invoices || []);
      setClients(
        clientsRes.ok && clientsData.success ? clientsData.clients || [] : []
      );
      setProjects(
        projectsRes.ok && projectsData.success ? projectsData.projects || [] : []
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

  const availableProjects = useMemo(() => {
    if (!form.clientId) return [];
    return projects.filter((p) => !p.clientId || p.clientId === form.clientId);
  }, [projects, form.clientId]);

  // Auto-computed total = subtotal + tax
  const computedTotal = useMemo(() => {
    const sub = Number(form.subtotal || 0);
    const tax = Number(form.taxAmount || 0);
    if (!Number.isFinite(sub) || !Number.isFinite(tax)) return 0;
    return sub + tax;
  }, [form.subtotal, form.taxAmount]);

  const filteredInvoices = useMemo(() => {
    const query = search.toLowerCase().trim();
    let result = invoices;

    if (statusFilter) {
      result = result.filter((i) => i.status === statusFilter);
    }

    if (query) {
      result = result.filter((i) =>
        [
          i.invoiceNumber,
          i.title,
          i.clientName,
          i.clientCompany,
          i.projectTitle,
        ].some((v) => v?.toLowerCase().includes(query))
      );
    }

    return result;
  }, [invoices, search, statusFilter]);

  const stats = useMemo(() => {
    const total = invoices.length;
    const paid = invoices.filter((i) => i.status === "PAID").length;
    const unpaid = invoices.filter(
      (i) =>
        i.status === "DRAFT" ||
        i.status === "SENT" ||
        i.status === "PARTIALLY_PAID" ||
        i.status === "OVERDUE"
    ).length;
    const outstanding = invoices.reduce((sum, i) => {
      if (i.status === "PAID" || i.status === "CANCELLED") return sum;
      const n = Number(i.totalAmount || 0);
      return sum + (Number.isFinite(n) ? n : 0);
    }, 0);
    return { total, paid, unpaid, outstanding };
  }, [invoices]);

  const openCreateModal = () => {
    setEditingInvoice(null);
    setForm({ ...emptyForm, invoiceNumber: generateInvoiceNumber() });
    setError("");
    setModalOpen(true);
  };

  const openEditModal = (invoice: Invoice) => {
    setEditingInvoice(invoice);
    setForm({
      invoiceNumber: invoice.invoiceNumber || "",
      title: invoice.title || "",
      description: invoice.description || "",
      clientId: invoice.clientId || "",
      projectId: invoice.projectId || "",
      status: invoice.status || "DRAFT",
      issueDate: toDateInputValue(invoice.issueDate) || today(),
      dueDate: toDateInputValue(invoice.dueDate),
      subtotal: invoice.subtotal ? String(invoice.subtotal) : "",
      taxAmount: invoice.taxAmount ? String(invoice.taxAmount) : "0",
      currency: invoice.currency || "USD",
    });
    setError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingInvoice(null);
    setForm(emptyForm);
    setError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!userId) {
      setError("Your account could not be verified. Please log in again.");
      return;
    }
    if (!form.invoiceNumber.trim()) {
      setError("Invoice number is required.");
      return;
    }
    if (!form.title.trim()) {
      setError("Invoice title is required.");
      return;
    }
    if (!form.clientId) {
      setError("Please select a client.");
      return;
    }
    if (form.subtotal.trim() === "" || Number(form.subtotal) < 0) {
      setError("Subtotal must be a valid non-negative number.");
      return;
    }
    if (form.taxAmount.trim() === "" || Number(form.taxAmount) < 0) {
      setError("Tax amount must be a valid non-negative number.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
        freelancerId: userId, // backend uses freelancerId in body
        invoiceNumber: form.invoiceNumber.trim(),
        title: form.title.trim(),
        description: form.description.trim() || null,
        clientId: form.clientId,
        projectId: form.projectId || null,
        status: form.status,
        issueDate: form.issueDate || null,
        dueDate: form.dueDate || null,
        subtotal: Number(form.subtotal),
        taxAmount: Number(form.taxAmount),
        total: computedTotal, // auto-computed, matches backend rule
        currency: form.currency || "USD",
      };

      const isEditing = Boolean(editingInvoice);
      const response = await fetch(
        isEditing ? `/api/invoices/${editingInvoice!.id}` : "/api/invoices",
        {
          method: isEditing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to save invoice.");
      }

      setModalOpen(false);
      setEditingInvoice(null);
      setForm(emptyForm);
      setSuccess(
        isEditing
          ? "Invoice updated successfully."
          : "Invoice created successfully."
      );

      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (invoice: Invoice) => {
    const confirmed = window.confirm(
      `Delete invoice "${invoice.invoiceNumber} — ${invoice.title}"?\n\nThis will also delete any payments attached to it. This cannot be undone.`
    );
    if (!confirmed) return;

    try {
      setDeletingId(invoice.id);
      setError("");
      setSuccess("");

      // NOTE: ?freelancerId= not ?userId=
      const response = await fetch(
        `/api/invoices/${invoice.id}?freelancerId=${encodeURIComponent(userId)}`,
        { method: "DELETE" }
      );
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to delete invoice.");
      }

      setInvoices((prev) => prev.filter((item) => item.id !== invoice.id));
      setSuccess("Invoice deleted successfully.");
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
            Invoices
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create, send, and track invoices for your clients.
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
            New Invoice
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
              <p className="text-sm font-medium text-slate-500">Total Invoices</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.total}
              </h2>
            </div>
            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <Receipt size={25} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Unpaid</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.unpaid}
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
              <p className="text-sm font-medium text-slate-500">Paid</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.paid}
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
              <p className="text-sm font-medium text-slate-500">Outstanding</p>
              <h2 className="mt-2 text-2xl font-bold text-slate-900">
                {loading
                  ? "—"
                  : `$${stats.outstanding.toLocaleString(undefined, {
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
            <h2 className="font-semibold text-slate-900">Invoice Directory</h2>
            <p className="mt-1 text-sm text-slate-500">
              {filteredInvoices.length} of {invoices.length} invoices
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
                placeholder="Search invoices..."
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
            <p className="mt-4 text-sm text-slate-500">Loading invoices...</p>
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-20 text-center">
            <div className="rounded-2xl bg-slate-100 p-5 text-slate-400">
              <Receipt size={35} />
            </div>
            <h3 className="mt-5 font-semibold text-slate-800">
              {search || statusFilter ? "No matching invoices" : "No invoices yet"}
            </h3>
            <p className="mt-2 max-w-sm text-sm text-slate-500">
              {search || statusFilter
                ? "Try different search terms or filters."
                : "Start billing clients by creating your first invoice."}
            </p>
            {!search && !statusFilter && (
              <button
                onClick={openCreateModal}
                className="mt-5 flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus size={17} />
                Create Your First Invoice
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
                    <th className="px-6 py-4 font-semibold">Invoice</th>
                    <th className="px-6 py-4 font-semibold">Status</th>
                    <th className="px-6 py-4 font-semibold">Amount</th>
                    <th className="px-6 py-4 font-semibold">Due Date</th>
                    <th className="px-6 py-4 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInvoices.map((invoice) => {
                    const overdue = isOverdue(invoice);
                    return (
                      <tr
                        key={invoice.id}
                        className="transition hover:bg-slate-50"
                      >
                        <td className="px-6 py-5">
                          <p className="text-sm font-semibold text-slate-800">
                            <span className="inline-flex items-center gap-1.5 text-slate-500">
                              <Hash size={12} />
                              {invoice.invoiceNumber}
                            </span>
                            <span className="ml-2">{invoice.title}</span>
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {invoice.clientName || "—"}
                            {invoice.clientCompany
                              ? ` · ${invoice.clientCompany}`
                              : ""}
                            {invoice.projectTitle
                              ? ` · ${invoice.projectTitle}`
                              : ""}
                          </p>
                        </td>
                        <td className="px-6 py-5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                              statusStyles[invoice.status] || statusStyles.DRAFT
                            }`}
                          >
                            {statusLabels[invoice.status] || invoice.status}
                          </span>
                        </td>
                        <td className="px-6 py-5 text-sm font-medium text-slate-700">
                          {formatMoney(invoice.totalAmount, invoice.currency)}
                        </td>
                        <td className="px-6 py-5 text-sm">
                          <span
                            className={`inline-flex items-center gap-1.5 ${
                              overdue ? "font-medium text-red-600" : "text-slate-600"
                            }`}
                          >
                            <Calendar size={14} />
                            {formatDate(invoice.dueDate)}
                            {overdue && (
                              <span className="ml-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-red-700">
                                Overdue
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="px-6 py-5">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => openEditModal(invoice)}
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-blue-50 hover:text-blue-600"
                              title="Edit invoice"
                              aria-label={`Edit ${invoice.invoiceNumber}`}
                            >
                              <Pencil size={17} />
                            </button>
                            <button
                              onClick={() => handleDelete(invoice)}
                              disabled={deletingId === invoice.id}
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                              title="Delete invoice"
                              aria-label={`Delete ${invoice.invoiceNumber}`}
                            >
                              {deletingId === invoice.id ? (
                                <Loader2 size={17} className="animate-spin" />
                              ) : (
                                <Trash2 size={17} />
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
              {filteredInvoices.map((invoice) => {
                const overdue = isOverdue(invoice);
                return (
                  <div
                    key={invoice.id}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-800">
                          {invoice.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Hash size={10} />
                            {invoice.invoiceNumber}
                          </span>
                          {" · "}
                          {invoice.clientName || "—"}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button
                          onClick={() => openEditModal(invoice)}
                          className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                          aria-label={`Edit ${invoice.invoiceNumber}`}
                        >
                          <Pencil size={17} />
                        </button>
                        <button
                          onClick={() => handleDelete(invoice)}
                          disabled={deletingId === invoice.id}
                          className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
                          aria-label={`Delete ${invoice.invoiceNumber}`}
                        >
                          {deletingId === invoice.id ? (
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
                          statusStyles[invoice.status] || statusStyles.DRAFT
                        }`}
                      >
                        {statusLabels[invoice.status] || invoice.status}
                      </span>
                      <span className="font-medium text-slate-700">
                        {formatMoney(invoice.totalAmount, invoice.currency)}
                      </span>
                      <span
                        className={`flex items-center gap-1 ${
                          overdue ? "text-red-600" : "text-slate-500"
                        }`}
                      >
                        <Calendar size={12} />
                        {formatDate(invoice.dueDate)}
                      </span>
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
          <div className="my-auto w-full max-w-3xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingInvoice ? "Edit Invoice" : "New Invoice"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {editingInvoice
                    ? "Update this invoice's details."
                    : "Fill in the invoice details below."}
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
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Invoice Number *
                  </label>
                  <div className="flex gap-2">
                    <input
                      required
                      value={form.invoiceNumber}
                      onChange={(e) =>
                        setForm({ ...form, invoiceNumber: e.target.value })
                      }
                      placeholder="INV-20261204-1234"
                      className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, invoiceNumber: generateInvoiceNumber() })
                      }
                      className="shrink-0 rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      title="Regenerate"
                    >
                      ⟳
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Title *
                  </label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. Website Design — Phase 1"
                    className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                  />
                </div>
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
                  placeholder="Optional description for the client..."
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
                    Subtotal *
                  </label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.subtotal}
                    onChange={(e) =>
                      setForm({ ...form, subtotal: e.target.value })
                    }
                    placeholder="0.00"
                    className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Tax Amount
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.taxAmount}
                    onChange={(e) =>
                      setForm({ ...form, taxAmount: e.target.value })
                    }
                    placeholder="0.00"
                    className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Total (auto-computed)
                  </label>
                  <div className="flex h-11 items-center rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-800">
                    {formatMoney(String(computedTotal), form.currency)}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Subtotal + Tax. Auto-calculated.
                  </p>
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
                    Issue Date
                  </label>
                  <input
                    type="date"
                    value={form.issueDate}
                    onChange={(e) =>
                      setForm({ ...form, issueDate: e.target.value })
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
                    : editingInvoice
                    ? "Update Invoice"
                    : "Create Invoice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}