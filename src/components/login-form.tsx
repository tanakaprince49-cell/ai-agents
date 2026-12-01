"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { CoolBlueWindBackdrop, EASE_LIQUID } from "@/components/motion-primitives";

export function LoginForm({ googleEnabled }: { googleEnabled: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState("");

  useEffect(() => {
    const err = new URLSearchParams(window.location.search).get("error");
    if (err) setError(err);
  }, []);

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
              <div>
                <label className="label" htmlFor="access-code">
                  Access code
                </label>
                <input
                  id="access-code"
                  className="input"
                  type="password"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Private beta — enter your code"
                  autoComplete="off"
                />
              </div>
              <a
                href={`/api/auth/google/start?code=${encodeURIComponent(code)}`}
                className="btn-secondary w-full !py-2.5"
                aria-label="Sign in with Google"
                onClick={(e) => {
                  if (!code.trim()) {
                    e.preventDefault();
                    setError("Enter your access code first — gdeck is in private beta.");
                  }
                }}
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
            </>
          ) : (
            <p className="text-xs leading-relaxed text-slate-600">
              Google sign-in is not configured yet. Set{" "}
              <span className="font-mono text-[11px]">GOOGLE_CLIENT_ID</span> and{" "}
              <span className="font-mono text-[11px]">GOOGLE_CLIENT_SECRET</span> in your
              environment variables.
            </p>
          )}

          {error ? <p className="text-xs leading-relaxed text-rose-600">{error}</p> : null}

          <p className="rounded-xl border border-blue-100 bg-blue-50/60 px-3.5 py-3 text-[11px] leading-relaxed text-slate-600">
            <span className="font-semibold text-slate-700">New here?</span> Google may show an
            &ldquo;app not verified&rdquo; notice — gdeck is in Google&rsquo;s verification
            process. Just click <span className="font-semibold">Advanced</span> →{" "}
            <span className="font-semibold">Go to gdeck</span> to continue. Your sign-in is
            secured by Google OAuth either way.
          </p>
        </div>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-500">
          Sessions remain active for 30 days on this device.
        </p>
      </motion.div>
    </div>
  );
}
