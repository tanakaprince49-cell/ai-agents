"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <p className="text-2xl font-bold tracking-tight text-slate-100">
            gdeck<span className="text-indigo-400">.</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Autonomous lead generation &amp; outreach</p>
        </div>
        <form onSubmit={submit} className="card space-y-4 p-6">
          <div>
            <label className="label">Dashboard password</label>
            <input
              className="input"
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="APP_PASSWORD"
            />
          </div>
          {error ? <p className="text-xs text-rose-400">{error}</p> : null}
          <button className="btn-primary w-full" type="submit" disabled={loading || !password}>
            {loading ? "Signing in…" : "Sign in"}
          </button>
          <p className="text-center text-[10px] text-slate-600">
            Set via the APP_PASSWORD environment variable · 30-day session
          </p>
        </form>
      </div>
    </div>
  );
}
