"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Compass,
  Lock,
  PlusCircle,
  Search,
  Sparkles,
} from "lucide-react";
import { CaseCard } from "@/components/CaseCard";
import { listPublicReports } from "@/services/data-client";
import type { ItemReport } from "@/types";

export default function LandingPage() {
  const [recentReports, setRecentReports] = useState<ItemReport[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    listPublicReports()
      .then((items) => {
        if (active) setRecentReports(items.slice(0, 3));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const steps = [
    {
      num: "01",
      title: "Report & Photo Scan",
      desc: "Upload a photo and Gemini extracts colors, brand cues, and distinguishing marks for review.",
      icon: Camera,
    },
    {
      num: "02",
      title: "AI Cross-Matching",
      desc: "Our weighted engine scores visual clues, descriptions, categories, location, and timing.",
      icon: Sparkles,
    },
    {
      num: "03",
      title: "Private Clue Check",
      desc: "Claimants answer safe questions built from hidden finder clues—AI never auto-approves.",
      icon: Lock,
    },
    {
      num: "04",
      title: "Verified Hand-Off",
      desc: "Only manual finder approval unlocks pickup instructions and closes the case as recovered.",
      icon: CheckCircle2,
    },
  ];

  return (
    <div className="space-y-16 pb-12">
      {/* Editorial Hero */}
      <section className="border-b border-[#E7E2D8] bg-gradient-to-b from-[#F3EFE6]/70 to-[#FAF8F5] py-14 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#D97706]/30 bg-white px-3.5 py-1 text-xs font-mono font-medium text-[#B45309]">
              <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
              <span>AI-POWERED COMMUNITY RECOVERY</span>
            </span>

            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-[#0F172A] leading-[1.1]">
              Reconnect lost belongings with privacy-first AI detective work.
            </h1>

            <p className="text-base sm:text-lg text-[#475569] leading-relaxed max-w-2xl">
              Submit a lost or found casefile in seconds. Gemini analyzes photographs,
              ranks candidate matches with transparent explanations, and guards every
              return with finder-held private clues before contact details ever unlock.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/report/lost"
                className="inline-flex items-center gap-2 rounded-lg bg-[#D97706] px-5 py-3 text-sm font-semibold text-white shadow-xs hover:bg-[#B45309] transition-colors"
              >
                <Search className="h-4 w-4" />
                <span>Report Lost Item</span>
              </Link>
              <Link
                href="/report/found"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white shadow-xs hover:bg-[#1E293B] transition-colors"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Report Found Item</span>
              </Link>
              <Link
                href="/explore"
                className="inline-flex items-center gap-2 rounded-lg border border-[#E7E2D8] bg-white px-5 py-3 text-sm font-semibold text-[#0F172A] hover:bg-[#F3EFE6] transition-colors"
              >
                <Compass className="h-4 w-4 text-[#475569]" />
                <span>Explore Active Cases</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Step Detective Workflow */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-[#B45309]">
              How It Works
            </span>
            <h2 className="font-serif text-3xl font-semibold text-[#0F172A] mt-1">
              From missing report to verified hand-off
            </h2>
          </div>
          <Link
            href="/auth"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B45309] hover:text-[#0F172A] transition-colors"
          >
            <span>Try Demo Workspace (Seeker &amp; Finder)</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className="rounded-xl border border-[#E7E2D8] bg-white p-5 space-y-3 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-[#D97706]">
                    STEP {step.num}
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F3EFE6] text-[#0F172A]">
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <h3 className="font-serif text-xl font-semibold text-[#0F172A]">
                  {step.title}
                </h3>
                <p className="text-sm text-[#475569] leading-relaxed">
                  {step.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent Casefiles */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-[#B45309]">
              Public Ledger
            </span>
            <h2 className="font-serif text-3xl font-semibold text-[#0F172A] mt-1">
              Recent Active Casefiles
            </h2>
          </div>
          <Link
            href="/explore"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E2D8] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F3EFE6] transition-colors"
          >
            <span>View All</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-80 rounded-xl border border-[#E7E2D8] bg-white animate-pulse"
              />
            ))}
          </div>
        ) : recentReports.length === 0 ? (
          <div className="rounded-xl border border-[#E7E2D8] bg-white p-10 text-center space-y-3">
            <p className="font-serif text-xl text-[#0F172A]">
              No active casefiles logged yet.
            </p>
            <p className="text-sm text-[#475569] max-w-md mx-auto">
              Report a lost or found item—or enter the Demo Workspace on the Dashboard to load sample community cases.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <Link
                href="/auth"
                className="rounded-lg bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E293B]"
              >
                Open Demo Workspace
              </Link>
              <Link
                href="/report/found"
                className="rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-4 py-2 text-sm font-semibold text-[#0F172A]"
              >
                Log First Found Item
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {recentReports.map((report) => (
              <CaseCard key={report.id} report={report} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
