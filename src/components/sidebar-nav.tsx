"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Bell,
  LayoutGrid,
  LogOut,
  Menu,
  Plus,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { EASE_LIQUID, AnimatedBar } from "@/components/motion-primitives";

type NavKey = "dashboard" | "leads" | "alerts" | "settings" | "onboarding";

const NAV_ITEMS: {
  href: string;
  label: string;
  key: NavKey;
}[] = [
  { href: "/dashboard", label: "Command Center", key: "dashboard" },
  { href: "/leads", label: "Prospect Queue", key: "leads" },
  { href: "/alerts", label: "Interested Buyers", key: "alerts" },
  { href: "/settings", label: "Settings & Billing", key: "settings" },
];

function NavIcon({ itemKey, className = "h-4 w-4" }: { itemKey: NavKey; className?: string }) {
  switch (itemKey) {
    case "dashboard":
      return <LayoutGrid className={className} />;
    case "leads":
      return <Users className={className} />;
    case "alerts":
      return <Bell className={className} />;
    case "settings":
      return <SlidersHorizontal className={className} />;
    case "onboarding":
      return <Plus className={className} />;
  }
}

export function SidebarNav({
  active,
  openAlerts,
  requestsToday,
  rpdLimit,
  rpmLimit,
  quotaResetAt,
  providerLabel,
  profileName,
  profileImage,
  showLogout,
}: {
  active: string;
  openAlerts: number;
  requestsToday: number;
  rpdLimit: number;
  rpmLimit: number;
  quotaResetAt?: string | null;
  providerLabel: string;
  profileName?: string;
  profileImage?: string;
  showLogout: boolean;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const quotaPct = Math.min(100, rpdLimit > 0 ? (requestsToday / rpdLimit) * 100 : 0);

  const navContent = (
    <div className="flex h-full flex-col">
      <Link
        href="/"
        onClick={() => setMobileOpen(false)}
        className="mb-7 flex items-center gap-2.5 px-2.5 py-1"
      >
        <img
          src="/images/gdeck-logo.png"
          alt="gdeck logo"
          referrerPolicy="no-referrer"
          className="h-8 w-8 rounded-lg border border-blue-100 object-cover shadow-sm"
        />
        <span className="font-display text-base font-bold tracking-tight text-slate-900">
          gdeck
        </span>
      </Link>

      <nav className="flex flex-1 flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const isActive = active === item.key;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`relative flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive ? "text-blue-700" : "text-slate-600 hover:bg-blue-50/70 hover:text-slate-900"
              }`}
            >
              {isActive ? (
                <motion.span
                  layoutId="sidebar-active-glass"
                  transition={{ duration: 0.25, ease: EASE_LIQUID }}
                  className="absolute inset-0 -z-10 rounded-xl border border-blue-200/80 bg-white/90 shadow-sm"
                />
              ) : null}
              <NavIcon itemKey={item.key} />
              <span className="flex-1">{item.label}</span>
              {item.key === "alerts" && openAlerts > 0 ? (
                <span className="rounded-md bg-blue-600 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-white">
                  {openAlerts}
                </span>
              ) : null}
            </Link>
          );
        })}

        <Link
          href="/onboarding"
          onClick={() => setMobileOpen(false)}
          className={`relative mt-2 flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
            active === "onboarding"
              ? "text-blue-700"
              : "text-blue-600 hover:bg-blue-50/90 hover:text-blue-700"
          }`}
        >
          {active === "onboarding" ? (
            <motion.span
              layoutId="sidebar-active-glass"
              transition={{ duration: 0.25, ease: EASE_LIQUID }}
              className="absolute inset-0 -z-10 rounded-xl border border-blue-200/80 bg-white/90 shadow-sm"
            />
          ) : null}
          <NavIcon itemKey="onboarding" />
          <span>New Campaign</span>
        </Link>
      </nav>

      <div className="mt-auto space-y-3 pt-4">
        <div className="glass-tint rounded-xl p-3.5">
          <div className="mb-1.5 flex items-center justify-between text-xs text-slate-600">
            <span className="font-medium">Daily engine capacity</span>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-800">
              {Math.min(requestsToday, rpdLimit)}/{rpdLimit}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-blue-100">
            <AnimatedBar
              pct={quotaPct}
              colorClass={quotaPct >= 100 ? "bg-rose-500" : quotaPct > 80 ? "bg-amber-500" : "bg-blue-600"}
            />
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            {providerLabel} · {rpmLimit}/min limit
          </p>
          {quotaResetAt ? (
            <p className="mt-1.5 rounded-md bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-700">
              Engine paused — resumes {quotaResetAt.slice(11, 16)} UTC
            </p>
          ) : null}
        </div>

        {profileName || profileImage ? (
          <Link
            href="/settings"
            className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors hover:bg-white/80"
          >
            {profileImage ? (
              <img
                src={profileImage}
                alt={profileName || "Profile"}
                referrerPolicy="no-referrer"
                className="h-7 w-7 rounded-lg border border-blue-100 object-cover"
              />
            ) : (
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-blue-100 bg-white text-xs font-bold text-blue-600">
                {(profileName || "g").charAt(0).toUpperCase()}
              </span>
            )}
            <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-700">
              {profileName || "Your profile"}
            </span>
          </Link>
        ) : null}

        {showLogout ? (
          <a
            href="/api/auth/logout"
            className="flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-white/80 hover:text-slate-900"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </a>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop liquid glass sidebar */}
      <aside className="glass-surface sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-y-0 border-l-0 border-r border-blue-100/80 px-3.5 py-5 lg:flex">
        {navContent}
      </aside>

      {/* Mobile compact header (<= 15% height) */}
      <header className="glass-surface sticky top-0 z-30 flex items-center justify-between border-x-0 border-t-0 border-b border-blue-100/80 px-4 py-3 lg:hidden">
        <Link href="/" className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <img
            src="/images/gdeck-logo.png"
            alt="gdeck logo"
            referrerPolicy="no-referrer"
            className="h-7 w-7 rounded-md border border-blue-100 object-cover"
          />
          <span className="font-display text-sm font-bold tracking-tight text-slate-900">
            gdeck
          </span>
        </Link>
        <div className="flex items-center gap-2">
          {openAlerts > 0 ? (
            <Link
              href="/alerts"
              className="rounded-lg bg-blue-600 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-white"
            >
              {openAlerts} hot
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle navigation menu"
            className="btn-secondary !px-2.5 !py-2"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <AnimatePresence>
        {mobileOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-sm lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.25, ease: EASE_LIQUID }}
              onClick={(e) => e.stopPropagation()}
              className="glass-surface h-full w-72 border-r border-blue-100 p-4"
            >
              {navContent}
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
