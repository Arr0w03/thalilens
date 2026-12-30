"use client";

import React, { useState } from "react";
import {
  Check,
  Cloud,
  CloudOff,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  X,
} from "lucide-react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

interface SupabaseSyncModalProps {
  open: boolean;
  userEmail: string | null;
  syncing: boolean;
  lastSyncedAt: string | null;
  onClose: () => void;
  onSyncNow: () => Promise<void>;
  onPullNow: () => Promise<void>;
}

export function SupabaseSyncModal({
  open,
  userEmail,
  syncing,
  lastSyncedAt,
  onClose,
  onSyncNow,
  onPullNow,
}: SupabaseSyncModalProps) {
  const [authTab, setAuthTab] = useState<"signin" | "signup" | "magic">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const configured = isSupabaseConfigured();

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabaseClient();
    if (!sb) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      if (authTab === "magic") {
        const { error } = await sb.auth.signInWithOtp({
          email: email.trim(),
          options: {
            emailRedirectTo:
              typeof window !== "undefined" ? window.location.origin : undefined,
          },
        });
        if (error) throw error;
        setStatusMsg("Magic sign-in link sent to your inbox.");
      } else if (authTab === "signup") {
        const { data, error } = await sb.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo:
              typeof window !== "undefined" ? window.location.origin : undefined,
          },
        });
        if (error) throw error;
        if (data.session) {
          setStatusMsg("Account created & connected to Supabase.");
        } else {
          setStatusMsg("Check your email to confirm your account, then sign in.");
        }
      } else {
        const { error } = await sb.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        setStatusMsg("Signed in cleanly. Syncing Supabase data...");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    const sb = getSupabaseClient();
    if (!sb) return;
    setBusy(true);
    await sb.auth.signOut();
    setBusy(false);
    setStatusMsg("Signed out. Local device data remains saved.");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-md">
      <div className="w-full max-w-md rounded-[22px] border border-[var(--border-strong)] bg-[var(--card)] p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2">
            {userEmail ? (
              <Cloud className="h-4 w-4 text-[var(--emerald)]" />
            ) : (
              <CloudOff className="h-4 w-4 text-[var(--muted)]" />
            )}
            <h3 className="text-base font-bold tracking-tight">
              Supabase Cloud Sync
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cloud sync dialog"
            className="rounded-lg p-1 text-[var(--muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!configured ? (
          <div className="rounded-xl bg-[var(--bg-subtle)] p-3.5 text-xs text-[var(--muted)]">
            Supabase environment variables are not configured on this host. Your
            logs remain saved offline in local storage.
          </div>
        ) : userEmail ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[var(--bg-subtle)] p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Connected Account
              </div>
              <div className="font-mono text-sm font-bold">{userEmail}</div>
              <div className="text-xs text-[var(--emerald)] flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5" />
                <span>
                  {lastSyncedAt
                    ? `Last synced at ${new Date(lastSyncedAt).toLocaleTimeString()}`
                    : "RLS-protected Postgres sync active"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={syncing}
                onClick={onSyncNow}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--primary)] px-4 py-2.5 text-xs font-bold text-[var(--primary-fg)] disabled:opacity-50"
              >
                {syncing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>Push Local &rarr; Cloud</span>
              </button>
              <button
                type="button"
                disabled={syncing}
                onClick={onPullNow}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2.5 text-xs font-semibold hover:bg-[var(--card-hover)] disabled:opacity-50"
              >
                <Cloud className="h-3.5 w-3.5" />
                <span>Pull Cloud Data</span>
              </button>
            </div>

            <div className="flex items-center justify-between border-t border-[var(--border)] pt-3">
              <button
                type="button"
                disabled={busy}
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--rose)] hover:bg-[var(--bg-subtle)]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Log out</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-[var(--bg-subtle)] px-4 py-2 text-xs font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-[var(--muted)]">
              Sign in with Supabase Auth to sync your body targets, scanned Indian
              meals, workouts, and weight trend across phone and desktop.
            </p>

            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-subtle)] p-1 text-xs font-semibold">
              {(
                [
                  { id: "signin", label: "Sign In" },
                  { id: "signup", label: "Sign Up" },
                  { id: "magic", label: "Magic Link" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setAuthTab(t.id);
                    setErrorMsg(null);
                    setStatusMsg(null);
                  }}
                  className={`rounded-lg py-1.5 transition ${
                    authTab === t.id
                      ? "bg-[var(--card)] text-[var(--fg)] shadow-xs"
                      : "text-[var(--muted)]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleAuth} className="space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-[var(--muted)]">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm outline-none focus:border-[var(--primary)]"
                />
              </div>

              {authTab !== "magic" ? (
                <div>
                  <label className="text-[11px] font-semibold text-[var(--muted)]">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm outline-none focus:border-[var(--primary)]"
                  />
                </div>
              ) : null}

              {errorMsg ? (
                <div className="rounded-xl bg-[var(--bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--rose)]">
                  {errorMsg}
                </div>
              ) : null}
              {statusMsg ? (
                <div className="rounded-xl bg-[var(--emerald-soft)] px-3 py-2 text-xs font-medium text-[var(--emerald)]">
                  {statusMsg}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--primary)] px-4 py-2.5 text-xs font-bold text-[var(--primary-fg)] disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Mail className="h-3.5 w-3.5" />
                )}
                <span>
                  {authTab === "magic"
                    ? "Send Magic Sign-In Link"
                    : authTab === "signup"
                    ? "Create Cloud Account"
                    : "Sign In & Sync"}
                </span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
