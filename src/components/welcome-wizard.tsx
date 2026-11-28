"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, Sparkles } from "lucide-react";
import { CoolBlueWindBackdrop, EASE_LIQUID } from "@/components/motion-primitives";

type Profile = {
  name?: string;
  email?: string;
  image?: string;
  role?: string;
  industry?: string;
  sellingTo?: string;
  useCase?: string;
  teamSize?: string;
};

const STEPS = ["You", "Industry", "Customers", "Goals"] as const;

const ROLES = ["Founder", "Sales & BD", "Marketer", "Agency owner", "Freelancer", "Other"];
const INDUSTRIES = [
  "SaaS / Software",
  "Marketing agency",
  "E-commerce",
  "Local services",
  "Real estate",
  "Recruiting",
  "Consulting",
  "Other",
];
const USE_CASES = [
  "Find clients for my own business",
  "Run outreach for my clients",
  "Partnerships & collaborations",
];
const TEAM_SIZES = ["Just me", "2–5", "6–20", "20+"];

const stepTransition = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
  transition: { duration: 0.25, ease: EASE_LIQUID },
} as const;

function Chip({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition-all ${
        selected
          ? "border-blue-500 bg-blue-50/90 text-blue-700 shadow-sm ring-2 ring-blue-500/20"
          : "border-blue-200/75 bg-white/70 text-slate-700 hover:border-blue-300 hover:bg-white"
      }`}
    >
      {label}
    </button>
  );
}

export function WelcomeWizard({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState(profile.name ?? "");
  const [role, setRole] = useState(profile.role ?? "");
  const [industry, setIndustry] = useState(profile.industry ?? "");
  const [sellingTo, setSellingTo] = useState(profile.sellingTo ?? "");
  const [useCase, setUseCase] = useState(profile.useCase ?? USE_CASES[0]);
  const [teamSize, setTeamSize] = useState(profile.teamSize ?? TEAM_SIZES[0]);

  const next = () => {
    setError(null);
    if (step === 1 && !name.trim()) {
      setError("What should we call you?");
      return;
    }
    if (step === 2 && !industry.trim()) {
      setError("Pick an industry — or type your own.");
      return;
    }
    if (step === 3 && !sellingTo.trim()) {
      setError("One sentence is enough — what do you sell and who buys it?");
      return;
    }
    setStep((s) => Math.min(4, s + 1));
  };

  const finish = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/onboarding/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, role, industry, sellingTo, useCase, teamSize }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Could not save your profile");
      router.push("/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center px-4 py-10">
      <CoolBlueWindBackdrop />
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: EASE_LIQUID }}
        className="w-full max-w-lg"
      >
        {/* Profile header — straight from Google */}
        <div className="mb-6 flex flex-col items-center text-center">
          {profile.image ? (
            <img
              src={profile.image}
              alt={profile.name ?? "Your profile photo"}
              referrerPolicy="no-referrer"
              className="mb-3 h-16 w-16 rounded-2xl border border-blue-100 object-cover shadow-glass"
            />
          ) : (
            <span className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-blue-100 bg-white font-display text-2xl font-bold text-blue-600 shadow-glass">
              {(profile.name ?? profile.email ?? "g").charAt(0).toUpperCase()}
            </span>
          )}
          <p className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Welcome{profile.name ? `, ${profile.name.split(/\s+/)[0]}` : ""} 👋
          </p>
          {profile.email ? (
            <p className="mt-1 text-xs text-slate-500">Signed in as {profile.email}</p>
          ) : null}
          <p className="mt-2 max-w-sm text-sm text-slate-600">
            Four quick questions so gdeck understands you and what you build.
          </p>
        </div>

        {/* Stepper */}
        <div className="glass-tint mb-5 flex items-center justify-center gap-3 rounded-2xl px-4 py-3 text-xs">
          {STEPS.map((label, i) => {
            const n = i + 1;
            const active = step >= n;
            const completed = step > n;
            return (
              <div key={label} className="flex items-center gap-2">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full border font-mono text-[11px] font-semibold transition-colors ${
                    completed
                      ? "border-blue-600 bg-blue-600 text-white"
                      : active
                        ? "border-blue-500 bg-white text-blue-700 shadow-sm"
                        : "border-blue-200 bg-white/50 text-slate-400"
                  }`}
                >
                  {completed ? <Check className="h-3.5 w-3.5" /> : n}
                </span>
                <span
                  className={`hidden whitespace-nowrap font-medium sm:inline ${
                    active ? "text-slate-900" : "text-slate-500"
                  }`}
                >
                  {label}
                </span>
                {i < STEPS.length - 1 ? <span className="text-blue-200">/</span> : null}
              </div>
            );
          })}
        </div>

        {error ? (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs font-medium text-rose-700">
            {error}
          </div>
        ) : null}

        <AnimatePresence mode="wait">
          {step === 1 ? (
            <motion.div key="w-1" {...stepTransition} className="card space-y-5 p-6">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                What should we call you, and what do you do?
              </h2>
              <div>
                <label className="label">Your name</label>
                <input
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Tanaka"
                  autoFocus
                />
              </div>
              <div>
                <label className="label">Your role</label>
                <div className="flex flex-wrap gap-2">
                  {ROLES.map((r) => (
                    <Chip key={r} label={r} selected={role === r} onClick={() => setRole(r)} />
                  ))}
                </div>
              </div>
              <WizardFooter onNext={next} nextLabel="Continue" />
            </motion.div>
          ) : null}

          {step === 2 ? (
            <motion.div key="w-2" {...stepTransition} className="card space-y-5 p-6">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  What industry do you build in?
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  This tunes how the AI searches for your buyers.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {INDUSTRIES.map((ind) => (
                  <Chip
                    key={ind}
                    label={ind}
                    selected={industry === ind}
                    onClick={() => setIndustry(ind)}
                  />
                ))}
              </div>
              <div>
                <label className="label">Or type your own</label>
                <input
                  className="input"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="e.g. Solar installation for commercial buildings"
                />
              </div>
              <WizardFooter onBack={() => setStep(1)} onNext={next} nextLabel="Continue" />
            </motion.div>
          ) : null}

          {step === 3 ? (
            <motion.div key="w-3" {...stepTransition} className="card space-y-5 p-6">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  What do you sell, and who buys it?
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  One plain sentence — this becomes the seed for your first campaign.
                </p>
              </div>
              <textarea
                className="input min-h-24"
                value={sellingTo}
                onChange={(e) => setSellingTo(e.target.value)}
                placeholder="Example: We build websites for law firms in Harare that still rely on word of mouth."
                autoFocus
              />
              <WizardFooter onBack={() => setStep(2)} onNext={next} nextLabel="Continue" />
            </motion.div>
          ) : null}

          {step === 4 ? (
            <motion.div key="w-4" {...stepTransition} className="card space-y-5 p-6">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                How will you use gdeck?
              </h2>
              <div>
                <label className="label">Primary goal</label>
                <div className="flex flex-col gap-2">
                  {USE_CASES.map((u) => (
                    <Chip key={u} label={u} selected={useCase === u} onClick={() => setUseCase(u)} />
                  ))}
                </div>
              </div>
              <div>
                <label className="label">Team size</label>
                <div className="flex flex-wrap gap-2">
                  {TEAM_SIZES.map((t) => (
                    <Chip
                      key={t}
                      label={t}
                      selected={teamSize === t}
                      onClick={() => setTeamSize(t)}
                    />
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-blue-100/80 pt-4">
                <p className="max-w-xs text-xs text-slate-500">
                  Next: launch your first campaign — the AI builds your buyer profile from these
                  answers.
                </p>
                <div className="flex gap-2.5">
                  <button className="btn-secondary" onClick={() => setStep(3)} disabled={saving}>
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </button>
                  <button className="btn-primary" onClick={finish} disabled={saving}>
                    <Sparkles className="h-4 w-4" />
                    {saving ? "Saving…" : "Finish Setup"}
                  </button>
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <p className="mt-4 text-center text-[11px] text-slate-500">
          You can edit all of this later in Settings → Profile.
        </p>
      </motion.div>
    </div>
  );
}

function WizardFooter({
  onBack,
  onNext,
  nextLabel,
}: {
  onBack?: () => void;
  onNext: () => void;
  nextLabel: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-blue-100/80 pt-4">
      <span />
      <div className="flex gap-2.5">
        {onBack ? (
          <button className="btn-secondary" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
        ) : null}
        <button className="btn-primary" onClick={onNext}>
          {nextLabel}
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
