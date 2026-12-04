"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  CreditCard,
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
  XCircle,
  RotateCcw,
  Hash,
  Wallet,
} from "lucide-react";

interface Payment {
  id: string;
  invoiceId: string;
  amount: string;
  currency?: string | null;
  status: string;
  paymentMethod?: string | null;
  transactionReference?: string | null;
  paidAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  invoiceNumber?: string | null;
  invoiceTitle?: string | null;
  clientName?: string | null;
  clientCompany?: string | null;
}

interface InvoiceOption {
  id: string;
  invoiceNumber: string;
  title: string;
  totalAmount: string;
  currency?: string | null;
  clientName?: string | null;
  clientCompany?: string | null;
  status: string;
}

interface PaymentForm {
  invoiceId: string;
  amount: string;
  status: string;
  paymentMethod: string;
  transactionReference: string;
  paidAt: string;
}

const today = () => new Date().toISOString().slice(0, 10);

const emptyForm: PaymentForm = {
  invoiceId: "",
  amount: "",
  status: "PENDING",
  paymentMethod: "",
  transactionReference: "",
  paidAt: "",
};

const STATUSES = ["PENDING", "COMPLETED", "FAILED", "REFUNDED"] as const;

const statusStyles: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  COMPLETED: "bg-green-50 text-green-700 border-green-200",
  FAILED: "bg-red-50 text-red-700 border-red-200",
  REFUNDED: "bg-purple-50 text-purple-700 border-purple-200",
};

const statusLabels: Record<string, string> = {
  PENDING: "Pending",
  COMPLETED: "Completed",
  FAILED: "Failed",
  REFUNDED: "Refunded",
};

const statusIcons: Record<string, typeof Clock> = {
  PENDING: Clock,
  COMPLETED: CheckCircle2,
  FAILED: XCircle,
  REFUNDED: RotateCcw,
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

export default function PaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [invoices, setInvoices] = useState<InvoiceOption[]>([]);
  const [userId, setUserId] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);

  const [form, setForm] = useState<PaymentForm>(emptyForm);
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

      // NOTE: payments and invoices both use ?freelancerId=
      const [paymentsRes, invoicesRes] = await Promise.all([
        fetch(
          `/api/payments?freelancerId=${encodeURIComponent(currentUserId)}`,
          { cache: "no-store" }
        ),
        fetch(
          `/api/invoices?freelancerId=${encodeURIComponent(currentUserId)}`,
          { cache: "no-store" }
        ),
      ]);

      const paymentsData = await paymentsRes.json();
      const invoicesData = await invoicesRes.json();

      if (!paymentsRes.ok || !paymentsData.success) {
        throw new Error(
          paymentsData.message || "Unable to retrieve payments."
        );
      }

      setPayments(paymentsData.payments || []);
      setInvoices(
        invoicesRes.ok && invoicesData.success ? invoicesData.invoices || [] : []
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

  // Compute remaining balance per invoice, only counting COMPLETED payments
  const invoiceBalances = useMemo(() => {
    const map = new Map<
      string,
      { total: number; paid: number; remaining: number; currency: string }
    >();
    for (const inv of invoices) {
      map.set(inv.id, {
        total: Number(inv.totalAmount || 0),
        paid: 0,
        remaining: Number(inv.totalAmount || 0),
        currency: inv.currency || "USD",
      });
    }
    for (const pay of payments) {
      if (pay.status !== "COMPLETED") continue;
      const entry = map.get(pay.invoiceId);
      if (!entry) continue;
      entry.paid += Number(pay.amount || 0);
      entry.remaining = entry.total - entry.paid;
    }
    return map;
  }, [invoices, payments]);

  // For the modal: suggest remaining balance when a new payment is being created
  const selectedInvoiceBalance = useMemo(() => {
    if (!form.invoiceId) return null;
    return invoiceBalances.get(form.invoiceId) || null;
  }, [form.invoiceId, invoiceBalances]);

  // For edit mode: what's the remaining balance excluding this payment?
  const editingRemainingBalance = useMemo(() => {
    if (!editingPayment) return null;
    const balance = invoiceBalances.get(editingPayment.invoiceId);
    if (!balance) return null;
    // If this payment is COMPLETED, add it back — because we're "un-committing" it for the edit
    const adjustment =
      editingPayment.status === "COMPLETED"
        ? Number(editingPayment.amount || 0)
        : 0;
    return balance.remaining + adjustment;
  }, [editingPayment, invoiceBalances]);

  const filteredPayments = useMemo(() => {
    const query = search.toLowerCase().trim();
    let result = payments;

    if (statusFilter) {
      result = result.filter((p) => p.status === statusFilter);
    }

    if (query) {
      result = result.filter((p) =>
        [
          p.invoiceNumber,
          p.invoiceTitle,
          p.clientName,
          p.clientCompany,
          p.paymentMethod,
          p.transactionReference,
        ].some((v) => v?.toLowerCase().includes(query))
      );
    }

    return result;
  }, [payments, search, statusFilter]);

  const stats = useMemo(() => {
    const total = payments.length;
    const completed = payments.filter((p) => p.status === "COMPLETED").length;
    const pending = payments.filter((p) => p.status === "PENDING").length;
    const totalReceived = payments.reduce((sum, p) => {
      if (p.status !== "COMPLETED") return sum;
      const n = Number(p.amount || 0);
      return sum + (Number.isFinite(n) ? n : 0);
    }, 0);
    return { total, completed, pending, totalReceived };
  }, [payments]);

  const openCreateModal = () => {
    setEditingPayment(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  };

  const openEditModal = (payment: Payment) => {
    setEditingPayment(payment);
    setForm({
      invoiceId: payment.invoiceId || "",
      amount: payment.amount ? String(payment.amount) : "",
      status: payment.status || "PENDING",
      paymentMethod: payment.paymentMethod || "",
      transactionReference: payment.transactionReference || "",
      paidAt: toDateInputValue(payment.paidAt),
    });
    setError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingPayment(null);
    setForm(emptyForm);
    setError("");
  };

  // When user selects an invoice, pre-fill amount with remaining balance
  const handleInvoiceChange = (invoiceId: string) => {
    const balance = invoiceBalances.get(invoiceId);
    setForm((prev) => ({
      ...prev,
      invoiceId,
      amount:
        balance && balance.remaining > 0
          ? balance.remaining.toFixed(2)
          : prev.amount,
    }));
  };

  // When status changes to COMPLETED and paidAt is empty, auto-fill with today
  const handleStatusChange = (status: string) => {
    setForm((prev) => ({
      ...prev,
      status,
      paidAt: status === "COMPLETED" && !prev.paidAt ? today() : prev.paidAt,
    }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!userId) {
      setError("Your account could not be verified. Please log in again.");
      return;
    }
    if (!form.invoiceId) {
      setError("Please select an invoice.");
      return;
    }
    if (form.amount.trim() === "" || Number(form.amount) <= 0) {
      setError("Amount must be a positive number.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const isEditing = Boolean(editingPayment);

      // For PUT: cannot change invoiceId or currency. Only send mutable fields.
      const payload = isEditing
        ? {
            freelancerId: userId,
            amount: Number(form.amount),
            status: form.status,
            paymentMethod: form.paymentMethod.trim() || null,
            transactionReference: form.transactionReference.trim() || null,
            paidAt: form.paidAt || null,
          }
        : {
            freelancerId: userId,
            invoiceId: form.invoiceId,
            amount: Number(form.amount),
            status: form.status,
            paymentMethod: form.paymentMethod.trim() || null,
            transactionReference: form.transactionReference.trim() || null,
            paidAt: form.paidAt || null,
          };

      const response = await fetch(
        isEditing ? `/api/payments/${editingPayment!.id}` : "/api/payments",
        {
          method: isEditing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to save payment.");
      }

      setModalOpen(false);
      setEditingPayment(null);
      setForm(emptyForm);
      setSuccess(
        isEditing
          ? "Payment updated successfully."
          : "Payment created successfully."
      );

      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (payment: Payment) => {
    const confirmed = window.confirm(
      `Delete this payment of ${formatMoney(payment.amount, payment.currency)}?\n\nThis will automatically update the invoice's payment status.`
    );
    if (!confirmed) return;

    try {
      setDeletingId(payment.id);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/payments/${payment.id}?freelancerId=${encodeURIComponent(userId)}`,
        { method: "DELETE" }
      );
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to delete payment.");
      }

      setPayments((prev) => prev.filter((item) => item.id !== payment.id));
      setSuccess("Payment deleted successfully.");

      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setDeletingId(null);
    }
  };

  // Determine which invoices to show in the dropdown:
  // - For create: all invoices that aren't fully paid
  // - For edit: only the current invoice (locked)
  const invoiceOptions = useMemo(() => {
    if (editingPayment) {
      const current = invoices.find((i) => i.id === editingPayment.invoiceId);
      return current ? [current] : [];
    }
    return invoices;
  }, [invoices, editingPayment]);

  return (
    <div className="space-y-8">
      {/* Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Payments
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Record and track payments against your invoices.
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
            Record Payment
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
              <p className="text-sm font-medium text-slate-500">Total Payments</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.total}
              </h2>
            </div>
            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <CreditCard size={25} />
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
              <p className="text-sm font-medium text-slate-500">Pending</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "—" : stats.pending}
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
              <p className="text-sm font-medium text-slate-500">Total Received</p>
              <h2 className="mt-2 text-2xl font-bold text-slate-900">
                {loading
                  ? "—"
                  : `$${stats.totalReceived.toLocaleString(undefined, {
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
            <h2 className="font-semibold text-slate-900">Payment History</h2>
            <p className="mt-1 text-sm text-slate-500">
              {filteredPayments.length} of {payments.length} payments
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
                placeholder="Search payments..."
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
            <p className="mt-4 text-sm text-slate-500">Loading payments...</p>
          </div>
        ) : filteredPayments.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-20 text-center">
            <div className="rounded-2xl bg-slate-100 p-5 text-slate-400">
              <CreditCard size={35} />
            </div>
            <h3 className="mt-5 font-semibold text-slate-800">
              {search || statusFilter
                ? "No matching payments"
                : "No payments yet"}
            </h3>
            <p className="mt-2 max-w-sm text-sm text-slate-500">
              {search || statusFilter
                ? "Try different search terms or filters."
                : "Record your first payment against an invoice."}
            </p>
            {!search && !statusFilter && (
              <button
                onClick={openCreateModal}
                className="mt-5 flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus size={17} />
                Record Your First Payment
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
                    <th className="px-6 py-4 font-semibold">Payment</th>
                    <th className="px-6 py-4 font-semibold">Invoice</th>
                    <th className="px-6 py-4 font-semibold">Status</th>
                    <th className="px-6 py-4 font-semibold">Date</th>
                    <th className="px-6 py-4 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayments.map((payment) => {
                    const StatusIcon =
                      statusIcons[payment.status] || CreditCard;
                    return (
                      <tr
                        key={payment.id}
                        className="transition hover:bg-slate-50"
                      >
                        <td className="px-6 py-5">
                          <p className="text-sm font-semibold text-slate-800">
                            {formatMoney(payment.amount, payment.currency)}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {payment.paymentMethod || "—"}
                            {payment.transactionReference
                              ? ` · ${payment.transactionReference}`
                              : ""}
                          </p>
                        </td>
                        <td className="px-6 py-5">
                          <p className="text-sm text-slate-700">
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <Hash size={12} />
                              {payment.invoiceNumber || "—"}
                            </span>
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {payment.clientName || "—"}
                            {payment.invoiceTitle
                              ? ` · ${payment.invoiceTitle}`
                              : ""}
                          </p>
                        </td>
                        <td className="px-6 py-5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                              statusStyles[payment.status] || statusStyles.PENDING
                            }`}
                          >
                            <StatusIcon size={12} />
                            {statusLabels[payment.status] || payment.status}
                          </span>
                        </td>
                        <td className="px-6 py-5 text-sm text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar size={14} className="text-slate-400" />
                            {formatDate(payment.paidAt || payment.createdAt)}
                          </span>
                        </td>
                        <td className="px-6 py-5">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => openEditModal(payment)}
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-blue-50 hover:text-blue-600"
                              title="Edit payment"
                              aria-label="Edit payment"
                            >
                              <Pencil size={17} />
                            </button>
                            <button
                              onClick={() => handleDelete(payment)}
                              disabled={deletingId === payment.id}
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                              title="Delete payment"
                              aria-label="Delete payment"
                            >
                              {deletingId === payment.id ? (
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
              {filteredPayments.map((payment) => {
                const StatusIcon = statusIcons[payment.status] || CreditCard;
                return (
                  <div
                    key={payment.id}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800">
                          {formatMoney(payment.amount, payment.currency)}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Hash size={10} />
                            {payment.invoiceNumber || "—"}
                          </span>
                          {" · "}
                          {payment.clientName || "—"}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button
                          onClick={() => openEditModal(payment)}
                          className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                          aria-label="Edit payment"
                        >
                          <Pencil size={17} />
                        </button>
                        <button
                          onClick={() => handleDelete(payment)}
                          disabled={deletingId === payment.id}
                          className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
                          aria-label="Delete payment"
                        >
                          {deletingId === payment.id ? (
                            <Loader2 size={17} className="animate-spin" />
                          ) : (
                            <Trash2 size={17} />
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium ${
                          statusStyles[payment.status] || statusStyles.PENDING
                        }`}
                      >
                        <StatusIcon size={12} />
                        {statusLabels[payment.status] || payment.status}
                      </span>
                      <span className="flex items-center gap-1 text-slate-500">
                        <Calendar size={12} />
                        {formatDate(payment.paidAt || payment.createdAt)}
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
          <div className="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingPayment ? "Edit Payment" : "Record Payment"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {editingPayment
                    ? "Update this payment's details."
                    : "Record a payment against one of your invoices."}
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
                  Invoice *
                </label>
                <select
                  required
                  value={form.invoiceId}
                  onChange={(e) => handleInvoiceChange(e.target.value)}
                  disabled={Boolean(editingPayment)}
                  className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
                >
                  <option value="">Select an invoice</option>
                  {invoiceOptions.map((inv) => {
                    const balance = invoiceBalances.get(inv.id);
                    const remaining = balance?.remaining ?? Number(inv.totalAmount);
                    return (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} — {inv.clientName || "—"} —{" "}
                        {formatMoney(inv.totalAmount, inv.currency)}
                        {remaining > 0 && inv.status !== "PAID"
                          ? ` (${formatMoney(
                              String(remaining),
                              inv.currency
                            )} remaining)`
                          : " (fully paid)"}
                      </option>
                    );
                  })}
                </select>
                {editingPayment && (
                  <p className="mt-1 text-xs text-slate-500">
                    The invoice cannot be changed after a payment is created.
                  </p>
                )}
              </div>

              {/* Balance preview for new payments */}
              {!editingPayment && selectedInvoiceBalance && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Invoice total</span>
                    <span className="font-medium text-slate-800">
                      {formatMoney(
                        String(selectedInvoiceBalance.total),
                        selectedInvoiceBalance.currency
                      )}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between text-slate-600">
                    <span>Already paid (completed)</span>
                    <span className="font-medium text-slate-800">
                      {formatMoney(
                        String(selectedInvoiceBalance.paid),
                        selectedInvoiceBalance.currency
                      )}
                    </span>
                  </div>
                  <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-slate-800">
                    <span className="font-semibold">Remaining balance</span>
                    <span className="font-bold">
                      {formatMoney(
                        String(selectedInvoiceBalance.remaining),
                        selectedInvoiceBalance.currency
                      )}
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Amount *
                  </label>
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) =>
                      setForm({ ...form, amount: e.target.value })
                    }
                    placeholder="0.00"
                    className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                  />
                  {editingPayment && editingRemainingBalance !== null && (
                    <p className="mt-1 text-xs text-slate-500">
                      Max allowed:{" "}
                      {formatMoney(
                        String(editingRemainingBalance),
                        editingPayment.currency || "USD"
                      )}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {statusLabels[s]}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-slate-500">
                    Only COMPLETED payments count toward the invoice balance.
                  </p>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Payment Method
                  </label>
                  <input
                    value={form.paymentMethod}
                    onChange={(e) =>
                      setForm({ ...form, paymentMethod: e.target.value })
                    }
                    placeholder="e.g. card, bank transfer, paypal"
                    className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Transaction Reference
                  </label>
                  <input
                    value={form.transactionReference}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        transactionReference: e.target.value,
                      })
                    }
                    placeholder="Optional reference ID"
                    className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Paid At
                  </label>
                  <input
                    type="date"
                    value={form.paidAt}
                    onChange={(e) =>
                      setForm({ ...form, paidAt: e.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Auto-set to today when status is COMPLETED and left blank.
                  </p>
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
                    : editingPayment
                    ? "Update Payment"
                    : "Record Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}