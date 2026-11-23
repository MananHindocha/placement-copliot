"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  Briefcase,
  KanbanSquare,
  MessageSquare,
  Target,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  FolderGit2,
  Swords,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { clsx } from "clsx";
import { motion, AnimatePresence } from "framer-motion";
import { getUserProfile, type UserProfile } from "@/lib/services/auth.service";
import { useAgent } from "@/context/AgentProvider";

interface NavItemDef {
  label: string;
  href: string;
  icon: React.ElementType;
  badgeType?: "approvals" | "tasks";
}

interface NavSectionDef {
  title: string;
  items: NavItemDef[];
}

const NAV_SECTIONS: NavSectionDef[] = [
  {
    title: "COMMAND",
    items: [
      { label: "Home", href: "/dashboard", icon: LayoutDashboard, badgeType: "approvals" },
      { label: "Study Plan", href: "/readiness", icon: Target, badgeType: "tasks" },
    ],
  },
  {
    title: "SIMULATION",
    items: [
      { label: "Practice Interviews", href: "/interview", icon: MessageSquare },
      { label: "Codebase Lab", href: "/interview/code-comprehension", icon: FolderGit2 },
    ],
  },
  {
    title: "INTELLIGENCE",
    items: [
      { label: "My Resume", href: "/resume", icon: FileText },
      { label: "Find Jobs", href: "/jobs", icon: Briefcase },
      { label: "My Applications", href: "/tracker", icon: KanbanSquare },
    ],
  },
  {
    title: "ARENA",
    items: [
      { label: "Squad Arena", href: "/compete", icon: Swords },
    ],
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { pendingApprovals } = useAgent();
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Restore collapsed state from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem("copilot:sidebar-collapsed");
      if (stored !== null) {
        setCollapsed(stored === "true");
      }
    } catch {
      // Safe fallback
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("copilot:sidebar-collapsed", String(next));
      } catch {
        // Safe fallback
      }
      return next;
    });
  }, []);

  // Listen for global Zen/Cinema Mode toggle event
  useEffect(() => {
    const handleZenToggle = () => toggleCollapsed();
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "\\") {
        e.preventDefault();
        toggleCollapsed();
      }
    };

    window.addEventListener("copilot:zen-mode-toggle", handleZenToggle);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("copilot:zen-mode-toggle", handleZenToggle);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [toggleCollapsed]);

  // Load user profile
  useEffect(() => {
    async function load() {
      try {
        const p = await getUserProfile();
        setProfile(p);
      } catch {
        // Safe fallback
      }
    }
    load();
  }, [pathname]);

  const initials = profile?.fullName
    ? profile.fullName
        .split(" ")
        .filter((part) => part.trim().length > 0)
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "ST";

  return (
    <aside
      className={clsx(
        "relative flex flex-col bg-[#040407]/90 backdrop-blur-2xl border-r border-white/[0.07] transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] shrink-0 z-30 select-none",
        collapsed ? "w-[68px]" : "w-[68px] sm:w-[240px]"
      )}
    >
      {/* Brand Header */}
      <div className="flex items-center gap-3 px-3.5 py-4 border-b border-white/[0.06] justify-center sm:justify-start overflow-hidden">
        <Link
          href="/dashboard"
          className="flex items-center justify-center w-9 h-9 rounded-xl bg-white/[0.04] border border-white/[0.1] shadow-[0_1px_0_0_rgba(255,255,255,0.08)_inset] hover:border-white/20 transition-all shrink-0"
        >
          <GraduationCap className="w-4 h-4 text-zinc-100" />
        </Link>
        {!collapsed && (
          <div className="overflow-hidden hidden sm:block">
            <p className="text-sm font-bold tracking-[-0.03em] text-codeai-gradient leading-tight truncate">
              Placement
            </p>
            <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400 leading-tight truncate mt-0.5">
              Co-pilot
            </p>
          </div>
        )}
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden py-3 px-2 space-y-4 custom-scrollbar">
        {NAV_SECTIONS.map((section) => (
          <div key={section.title} className="space-y-1">
            {!collapsed && (
              <div className="px-2.5 pt-1.5 pb-1 text-[9px] font-mono uppercase tracking-[0.2em] text-zinc-400 font-semibold hidden sm:block">
                {section.title}
              </div>
            )}
            {section.items.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              const approvalCount = pendingApprovals?.length || 0;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={pathname.startsWith("/auth") ? false : undefined}
                  aria-label={item.label}
                  title={collapsed ? item.label : undefined}
                  className={clsx(
                    "relative flex items-center gap-3 px-2.5 sm:px-3 py-2 rounded-xl transition-all duration-200 group justify-center sm:justify-start",
                    active
                      ? "text-white font-medium"
                      : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.03]"
                  )}
                >
                  {/* Shared Element Active Pill indicator */}
                  {active && (
                    <motion.div
                      layoutId="active-nav-pill"
                      className="absolute inset-0 rounded-xl bg-white/[0.07] border border-white/[0.12] shadow-[0_1px_0_0_rgba(255,255,255,0.1)_inset] codeai-shimmer-top"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    />
                  )}

                  <Icon
                    className={clsx(
                      "w-4 h-4 shrink-0 transition-colors z-10",
                      active ? "text-indigo-400" : "text-zinc-500 group-hover:text-zinc-300"
                    )}
                    strokeWidth={1.75}
                  />

                  {!collapsed && (
                    <span className="text-[13px] font-medium truncate hidden sm:inline z-10">
                      {item.label}
                    </span>
                  )}

                  {/* Micro Badges */}
                  {!collapsed && item.badgeType === "approvals" && approvalCount > 0 && (
                    <span className="ml-auto px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-mono font-bold tabular-nums z-10 hidden sm:inline-block">
                      {approvalCount}
                    </span>
                  )}

                  {active && !collapsed && (
                    <div className="ml-auto w-1.5 h-1.5 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)] z-10 hidden sm:block" />
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* User Status Bar */}
      <div className={clsx("px-2.5 py-3 border-t border-white/[0.06] bg-white/[0.01]", collapsed && "px-2")}>
        <div className={clsx("flex items-center gap-3 justify-center sm:justify-start", collapsed && "justify-center")}>
          <div className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/[0.08] shadow-[0_1px_0_0_rgba(255,255,255,0.06)_inset] flex items-center justify-center shrink-0">
            <span className="text-xs font-mono font-semibold text-zinc-200">{initials}</span>
          </div>
          {!collapsed && (
            <div className="overflow-hidden hidden sm:block">
              <p className="text-[13px] font-medium text-zinc-200 truncate leading-tight">
                {profile?.fullName || "Student Account"}
              </p>
              <p className="text-[10px] font-mono text-zinc-400 truncate leading-tight mt-0.5">
                {profile?.branch && profile?.college
                  ? `${profile.branch.split(" ")[0]} @ ${profile.college}`
                  : profile?.email || "Placement Candidate"}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Desktop Collapse / Expand Toggle Button */}
      <button
        onClick={toggleCollapsed}
        className="hidden sm:flex absolute -right-3 top-13 z-40 items-center justify-center w-6 h-6 rounded-full bg-[#09090f] border border-white/[0.12] text-zinc-400 hover:text-white hover:border-white/30 hover:bg-[#14141e] transition-all cursor-pointer shadow-md"
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        title={collapsed ? "Expand sidebar (Cmd+\\)" : "Collapse sidebar (Cmd+\\)"}
      >
        {collapsed ? (
          <ChevronRight className="w-3.5 h-3.5" />
        ) : (
          <ChevronLeft className="w-3.5 h-3.5" />
        )}
      </button>
    </aside>
  );
}
