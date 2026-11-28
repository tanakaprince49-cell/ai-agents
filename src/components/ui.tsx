import type { ReactNode } from "react";
import { AnimatedBar, GlassCardMotion, GlassFadeIn } from "@/components/motion-primitives";

export function Badge({
  children,
  tone = "slate",
  className = "",
}: {
  children: ReactNode;
  tone?: "slate" | "indigo" | "emerald" | "amber" | "rose" | "sky" | "violet";
  className?: string;
}) {
  const tones: Record<string, string> = {
    slate: "bg-slate-100/90 text-slate-700 border-slate-200/80",
    indigo: "bg-blue-50/90 text-blue-700 border-blue-200/80",
    emerald: "bg-emerald-50/90 text-emerald-700 border-emerald-200/80",
    amber: "bg-amber-50/90 text-amber-800 border-amber-200/80",
    rose: "bg-rose-50/90 text-rose-700 border-rose-200/80",
    sky: "bg-sky-50/90 text-sky-700 border-sky-200/80",
    violet: "bg-indigo-50/90 text-indigo-700 border-indigo-200/80",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function StatCard({
  label,
  value,
  sub,
  tone = "slate",
  icon,
  delay = 0,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "slate" | "indigo" | "emerald" | "amber" | "rose";
  icon?: ReactNode;
  delay?: number;
}) {
  const accents: Record<string, string> = {
    slate: "text-slate-900",
    indigo: "text-blue-600",
    emerald: "text-emerald-700",
    amber: "text-amber-700",
    rose: "text-rose-700",
  };
  return (
    <GlassCardMotion delay={delay} className="card p-5 hover:shadow-glass-hover">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        {icon ? (
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            {icon}
          </span>
        ) : null}
      </div>
      <p className={`mt-2.5 font-display text-2xl font-bold tracking-tight tabular-nums ${accents[tone]}`}>
        {value}
      </p>
      {sub ? <p className="mt-1 text-xs text-slate-500">{sub}</p> : null}
    </GlassCardMotion>
  );
}

export function Meter({
  value,
  max,
  tone = "indigo",
  label,
}: {
  value: number;
  max: number;
  tone?: "indigo" | "emerald" | "amber" | "rose";
  label?: string;
}) {
  const pct = Math.min(100, max > 0 ? (value / max) * 100 : 0);
  const bars: Record<string, string> = {
    indigo: "bg-gradient-to-r from-blue-500 to-blue-600",
    emerald: "bg-gradient-to-r from-emerald-500 to-emerald-600",
    amber: "bg-gradient-to-r from-amber-500 to-amber-600",
    rose: "bg-gradient-to-r from-rose-500 to-rose-600",
  };
  return (
    <div>
      {label ? (
        <div className="mb-1.5 flex justify-between text-xs text-slate-600">
          <span>{label}</span>
          <span className="font-mono text-[11px] font-medium tabular-nums text-slate-700">
            {value} / {max}
          </span>
        </div>
      ) : null}
      <div className="h-2 w-full overflow-hidden rounded-full bg-blue-100/80">
        <AnimatedBar pct={pct} colorClass={bars[tone]} />
      </div>
    </div>
  );
}

export function ScoreBar({ score }: { score: number }) {
  const tone =
    score >= 80
      ? "bg-emerald-500"
      : score >= 65
        ? "bg-blue-600"
        : score >= 50
          ? "bg-amber-500"
          : "bg-rose-500";
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-blue-100/90">
        <AnimatedBar pct={score} colorClass={tone} />
      </div>
      <span className="font-mono text-xs font-semibold tabular-nums text-slate-700">{score}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <GlassFadeIn className="card flex flex-col items-center justify-center px-6 py-14 text-center">
      <p className="font-display text-base font-semibold text-slate-900">{title}</p>
      <p className="mt-1.5 max-w-md text-sm text-slate-600">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </GlassFadeIn>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <GlassFadeIn className="mb-7 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-slate-600">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2.5">{actions}</div> : null}
    </GlassFadeIn>
  );
}
