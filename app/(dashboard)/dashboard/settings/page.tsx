"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  User as UserIcon,
  Mail,
  Phone,
  FileText,
  Image as ImageIcon,
  Save,
  Loader2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  Shield,
  Calendar,
  BadgeCheck,
} from "lucide-react";

interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  phone?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

interface ProfileForm {
  name: string;
  phone: string;
  bio: string;
  avatarUrl: string;
}

const emptyForm: ProfileForm = {
  name: "",
  phone: "",
  bio: "",
  avatarUrl: "",
};

const roleLabels: Record<string, string> = {
  CLIENT: "Client",
  FREELANCER: "Freelancer",
  BOTH: "Freelancer & Client",
  ADMIN: "Administrator",
};

function formatDate(date: string | null | undefined): string {
  if (!date) return "—";
  try {
    return new Date(date).toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return "—";
  }
}

function getInitials(name: string): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function SettingsPage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [form, setForm] = useState<ProfileForm>(emptyForm);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [avatarPreviewError, setAvatarPreviewError] = useState(false);

  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const res = await fetch("/api/auth/profile", { cache: "no-store" });
      const data = await res.json();

      if (!res.ok || !data.success || !data.user) {
        throw new Error(data.message || "Unable to load your profile.");
      }

      setUser(data.user);
      setForm({
        name: data.user.name || "",
        phone: data.user.phone || "",
        bio: data.user.bio || "",
        avatarUrl: data.user.avatarUrl || "",
      });
      setAvatarPreviewError(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const isDirty =
    user !== null &&
    (form.name !== (user.name || "") ||
      form.phone !== (user.phone || "") ||
      form.bio !== (user.bio || "") ||
      form.avatarUrl !== (user.avatarUrl || ""));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!form.name.trim() || form.name.trim().length < 2) {
      setError("Name must be at least 2 characters.");
      return;
    }
    if (form.name.trim().length > 150) {
      setError("Name cannot exceed 150 characters.");
      return;
    }
    if (form.phone.length > 30) {
      setError("Phone number cannot exceed 30 characters.");
      return;
    }
    if (form.bio.length > 500) {
      setError("Bio cannot exceed 500 characters.");
      return;
    }
    if (form.avatarUrl.length > 2048) {
      setError("Avatar URL is too long.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      // PATCH — the profile route only exports PATCH, not PUT
      const response = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone.trim() || null,
          bio: form.bio.trim() || null,
          avatarUrl: form.avatarUrl.trim() || null,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to update profile.");
      }

      setUser(data.user);
      setSuccess("Profile updated successfully.");
      setAvatarPreviewError(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (!user) return;
    setForm({
      name: user.name || "",
      phone: user.phone || "",
      bio: user.bio || "",
      avatarUrl: user.avatarUrl || "",
    });
    setError("");
    setSuccess("");
    setAvatarPreviewError(false);
  };

  return (
    <div className="space-y-8">
      {/* Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Settings
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your account information and profile.
          </p>
        </div>
        <button
          onClick={fetchProfile}
          disabled={loading || saving}
          className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      {/* Feedback */}
      {success && (
        <div className="flex items-center justify-between rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={18} />
            {success}
          </div>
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

      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-24 shadow-sm">
          <Loader2 className="animate-spin text-blue-600" size={35} />
          <p className="mt-4 text-sm text-slate-500">Loading your profile...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left: Profile summary card */}
          <div className="lg:col-span-1">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-col items-center text-center">
                {form.avatarUrl && !avatarPreviewError ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={form.avatarUrl}
                    alt={form.name || "Avatar"}
                    className="h-24 w-24 rounded-full border-4 border-white object-cover shadow-lg"
                    onError={() => setAvatarPreviewError(true)}
                  />
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-3xl font-bold text-white shadow-lg">
                    {getInitials(form.name)}
                  </div>
                )}

                <h2 className="mt-4 text-lg font-bold text-slate-900">
                  {form.name || "Your Name"}
                </h2>

                {user && (
                  <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-blue-700">
                    <BadgeCheck size={14} />
                    {roleLabels[user.role] || user.role}
                  </div>
                )}

                {user?.bio && (
                  <p className="mt-3 line-clamp-4 text-sm text-slate-500">
                    {user.bio}
                  </p>
                )}
              </div>

              <div className="mt-6 space-y-3 border-t border-slate-100 pt-5 text-sm">
                <div className="flex items-start gap-2 text-slate-600">
                  <Mail size={15} className="mt-0.5 shrink-0 text-slate-400" />
                  <span className="break-all">{user?.email || "—"}</span>
                </div>
                {user?.phone && (
                  <div className="flex items-start gap-2 text-slate-600">
                    <Phone size={15} className="mt-0.5 shrink-0 text-slate-400" />
                    <span>{user.phone}</span>
                  </div>
                )}
                {user?.createdAt && (
                  <div className="flex items-start gap-2 text-slate-600">
                    <Calendar
                      size={15}
                      className="mt-0.5 shrink-0 text-slate-400"
                    />
                    <span>Joined {formatDate(user.createdAt)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Security info card */}
            <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2 text-slate-800">
                <Shield size={18} className="text-blue-600" />
                <h3 className="font-semibold">Account Security</h3>
              </div>
              <p className="mt-2 text-sm text-slate-500">
                Your password and email address can only be changed from a
                secure session. Contact support if you need to update your
                email.
              </p>
              <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
                <p>
                  <span className="font-medium text-slate-700">Email:</span>{" "}
                  {user?.email || "—"}
                </p>
                <p className="mt-1">
                  <span className="font-medium text-slate-700">Role:</span>{" "}
                  {user ? roleLabels[user.role] || user.role : "—"}
                </p>
              </div>
            </div>
          </div>

          {/* Right: Edit profile form */}
          <div className="lg:col-span-2">
            <form
              onSubmit={handleSubmit}
              className="rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="border-b border-slate-100 px-6 py-5">
                <h2 className="text-lg font-semibold text-slate-900">
                  Profile Information
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Update your personal details. Changes are saved immediately.
                </p>
              </div>

              <div className="space-y-5 p-6">
                <div>
                  <label className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700">
                    <UserIcon size={14} className="text-slate-400" />
                    Full Name *
                  </label>
                  <input
                    required
                    minLength={2}
                    maxLength={150}
                    value={form.name}
                    onChange={(e) =>
                      setForm({ ...form, name: e.target.value })
                    }
                    placeholder="Your full name"
                    className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    {form.name.length}/150 characters (minimum 2)
                  </p>
                </div>

                <div>
                  <label className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700">
                    <Mail size={14} className="text-slate-400" />
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={user?.email || ""}
                    disabled
                    className="h-11 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-500"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Email cannot be changed here. Contact support if you need to
                    update it.
                  </p>
                </div>

                <div>
                  <label className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700">
                    <Phone size={14} className="text-slate-400" />
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    maxLength={30}
                    value={form.phone}
                    onChange={(e) =>
                      setForm({ ...form, phone: e.target.value })
                    }
                    placeholder="+234 800 000 0000"
                    className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Optional. Max 30 characters.
                  </p>
                </div>

                <div>
                  <label className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700">
                    <ImageIcon size={14} className="text-slate-400" />
                    Avatar URL
                  </label>
                  <input
                    type="url"
                    value={form.avatarUrl}
                    onChange={(e) => {
                      setAvatarPreviewError(false);
                      setForm({ ...form, avatarUrl: e.target.value });
                    }}
                    placeholder="https://example.com/avatar.jpg"
                    className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Optional. Paste a URL to your profile photo. Changes appear
                    in the preview on the left.
                  </p>
                  {avatarPreviewError && form.avatarUrl && (
                    <p className="mt-1 text-xs text-red-600">
                      Could not load image from this URL. Check the link and try
                      again.
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700">
                    <FileText size={14} className="text-slate-400" />
                    Bio
                  </label>
                  <textarea
                    rows={4}
                    maxLength={500}
                    value={form.bio}
                    onChange={(e) =>
                      setForm({ ...form, bio: e.target.value })
                    }
                    placeholder="A short description about you and what you do..."
                    className="w-full resize-none rounded-xl border border-slate-200 p-4 text-sm outline-none focus:border-blue-500"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    {form.bio.length}/500 characters
                  </p>
                </div>

                {error && (
                  <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                    {error}
                  </p>
                )}
              </div>

              <div className="flex flex-col-reverse justify-end gap-3 border-t border-slate-100 px-6 py-4 sm:flex-row">
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={saving || !isDirty}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Reset
                </button>
                <button
                  type="submit"
                  disabled={saving || !isDirty}
                  className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <Loader2 size={17} className="animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save size={17} />
                      Save Changes
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}