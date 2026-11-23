"use client";

import Link from "next/link";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import {
  ArrowLeft,
  ArrowRight,
  Flame,
  Layers,
  Layout,
  Server,
  Brain,
  Cloud,
  Activity,
  BarChart3,
  Smartphone,
  ShieldAlert,
} from "lucide-react";
import { clsx } from "clsx";
import { QUESTION_BANK_ROLES, type InterviewRoleMeta } from "@/lib/interview-roles";

// Map string icon names to Lucide icon components
const ROLE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Layers,
  Layout,
  Server,
  Brain,
  Cloud,
  Activity,
  BarChart3,
  Smartphone,
  ShieldAlert,
};

const ACCENT_STYLES: Record<
  InterviewRoleMeta["accent"],
  {
    iconBg: string;
    iconColor: string;
    borderHover: string;
    glowHover: string;
    badgeVariant: "indigo" | "emerald" | "amber" | "violet" | "rose";
  }
> = {
  indigo: {
    iconBg: "bg-white/[0.04] border-white/[0.08] group-hover:border-violet-500/30",
    iconColor: "text-violet-300",
    borderHover: "hover:border-violet-500/30",
    glowHover: "",
    badgeVariant: "indigo",
  },
  cyan: {
    iconBg: "bg-white/[0.04] border-white/[0.08] group-hover:border-cyan-500/30",
    iconColor: "text-cyan-400",
    borderHover: "hover:border-cyan-500/30",
    glowHover: "",
    badgeVariant: "indigo",
  },
  blue: {
    iconBg: "bg-white/[0.04] border-white/[0.08] group-hover:border-sky-500/30",
    iconColor: "text-sky-400",
    borderHover: "hover:border-sky-500/30",
    glowHover: "",
    badgeVariant: "indigo",
  },
  purple: {
    iconBg: "bg-white/[0.04] border-white/[0.08] group-hover:border-purple-500/30",
    iconColor: "text-purple-300",
    borderHover: "hover:border-purple-500/30",
    glowHover: "",
    badgeVariant: "violet",
  },
  sky: {
    iconBg: "bg-white/[0.04] border-white/[0.08] group-hover:border-sky-500/30",
    iconColor: "text-sky-300",
    borderHover: "hover:border-sky-500/30",
    glowHover: "",
    badgeVariant: "indigo",
  },
  rose: {
    iconBg: "bg-white/[0.04] border-white/[0.08] group-hover:border-rose-500/30",
    iconColor: "text-rose-400",
    borderHover: "hover:border-rose-500/30",
    glowHover: "",
    badgeVariant: "rose",
  },
  amber: {
    iconBg: "bg-white/[0.04] border-white/[0.08] group-hover:border-amber-500/30",
    iconColor: "text-amber-400",
    borderHover: "hover:border-amber-500/30",
    glowHover: "",
    badgeVariant: "amber",
  },
  emerald: {
    iconBg: "bg-white/[0.04] border-white/[0.08] group-hover:border-emerald-500/30",
    iconColor: "text-emerald-400",
    borderHover: "hover:border-emerald-500/30",
    glowHover: "",
    badgeVariant: "emerald",
  },
  violet: {
    iconBg: "bg-white/[0.04] border-white/[0.08] group-hover:border-violet-500/30",
    iconColor: "text-violet-400",
    borderHover: "hover:border-violet-500/30",
    glowHover: "",
    badgeVariant: "violet",
  },
};

export default function ResumeGrillRoleSelectionPage() {
  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* ─── HEADER BAR ──────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-white/[0.08] gap-4">
        <div>
          <Link
            href="/interview"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors mb-3 group font-medium"
          >
            <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
            <span>Back to Interview Modes</span>
          </Link>
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.08] backdrop-blur-md mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
              <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-300">
                Deep Architecture &amp; Project Probe
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-codeai-gradient flex items-center gap-3">
              <div className="p-2 rounded-xl bg-white/[0.04] text-amber-400 border border-white/[0.08] shadow-inner">
                <Flame className="w-5 h-5" />
              </div>
              <span>Choose Your Interview Role</span>
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1.5 max-w-2xl leading-relaxed">
            Select your target engineering role to experience an in-depth technical interview based on your projects, architecture, and engineering decisions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="px-3 py-1 rounded-full bg-white/[0.03] border border-white/[0.08] text-zinc-400 text-xs font-mono font-medium tabular-nums">
            {QUESTION_BANK_ROLES.length} ROLES AVAILABLE
          </div>
        </div>
      </div>

      {/* ─── ROLES RESPONSIVE GRID (2 OR 3 COLS DESKTOP, 1 COL MOBILE) ───────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {QUESTION_BANK_ROLES.map((role) => {
          const IconComponent = ROLE_ICONS[role.iconName] || Layers;
          const styling = ACCENT_STYLES[role.accent] || ACCENT_STYLES.amber;

          return (
            <Link
              key={role.slug}
              href={`/interview/resume-grill/${role.slug}`}
              className="block group focus:outline-none"
            >
              <Card
                className={clsx(
                  "h-full p-5 sm:p-6 codeai-bento-card codeai-shimmer-top rounded-2xl transition-all duration-300 cursor-pointer flex flex-col justify-between space-y-4 hover:border-white/[0.18] hover:shadow-[0_0_35px_-10px_rgba(255,255,255,0.08)]",
                  styling.borderHover,
                  styling.glowHover
                )}
              >
                {/* Top Section: Icon & Category */}
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div
                      className={clsx(
                        "w-11 h-11 rounded-xl border flex items-center justify-center transition-colors shadow-inner",
                        styling.iconBg,
                        styling.iconColor
                      )}
                    >
                      <IconComponent className="w-5 h-5" />
                    </div>

                    <Badge variant={styling.badgeVariant} size="sm">
                      {role.category}
                    </Badge>
                  </div>

                  {/* Role Title & Description */}
                  <div>
                    <h3 className="text-lg font-bold text-zinc-100 group-hover:text-white transition-colors tracking-tight">
                      {role.title}
                    </h3>
                    <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed line-clamp-3">
                      {role.description}
                    </p>
                  </div>
                </div>

                {/* Bottom Section: Topic Tags & Explore Indicator */}
                <div className="pt-3 border-t border-white/[0.08] space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {role.tags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[10px] font-medium font-mono px-2 py-0.5 rounded-md bg-white/[0.03] text-zinc-400 border border-white/[0.06] transition-colors"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-1 text-xs font-semibold text-zinc-400 group-hover:text-white transition-colors">
                    <span>Explore Technical Grill</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
