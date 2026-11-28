"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Lock } from "lucide-react";
import { CoolBlueWindBackdrop, EASE_LIQUID } from "@/components/motion-primitives";

export function LoginForm({ googleEnabled }: { googleEnabled: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const err = new URLSearchParams(window.location.search).get("error");
    if (err) setError(err);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Login failed");
      const next = new URLSearchParams(window.location.search).get("next") ?? "/dashboard";
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center px-6">
      <CoolBlueWindBackdrop />
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: EASE_LIQUID }}
        className="w-full max-w-sm"
      >
        <div className="mb-8 flex flex-col items-center text-center">
          <img
            src="/images/gdeck-logo.png"
            alt="gdeck logo"
            referrerPolicy="no-referrer"
            className="mb-3 h-12 w-12 rounded-2xl border border-blue-100 object-cover shadow-glass"
          />
          <p className="font-display text-2xl font-bold tracking-tight text-slate-900">gdeck</p>
          <p className="mt-1 text-xs text-slate-500">
            Sign in to manage your campaigns and buyer replies
          </p>
        </div>

        <div className="card space-y-4 p-6">
          {googleEnabled ? (
            <>
              <a
                href="/api/auth/google/start"
                className="btn-secondary w-full !py-2.5"
                aria-label="Sign in with Google"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
                  />
                </svg>
                Continue with Google
              </a>
              <div className="flex items-center gap-3 text-[11px] font-medium text-slate-400">
                <span className="h-px flex-1 bg-blue-100" />
                or
                <span className="h-px flex-1 bg-blue-100" />
              </div>
            </>
          ) : null}

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="label">Workspace password</label>
              <div className="relative">
                <input
                  className="input pr-9"
                  type="password"
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter workspace password"
                />
                <Lock className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-slate-400" />
              </div>
            </div>
            <button className="btn-primary w-full" type="submit" disabled={loading || !password}>
              {loading ? "Signing in…" : "Sign in to Workspace"}
            </button>
          </form>

          {error ? <p className="text-xs leading-relaxed text-rose-600">{error}</p> : null}
        </div>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-500">
          Sessions remain active for 30 days on this device.
        </p>
      </motion.div>
    </div>
  );
}
