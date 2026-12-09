"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Compass,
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
      num: "1",
      title: "Post in 30 Seconds",
      desc: "Add a photo and quick note. AI reads colors, brand, and details automatically.",
      icon: Camera,
    },
    {
      num: "2",
      title: "AI Finds Matches",
      desc: "We compare lost and found posts by photo, description, place, and time.",
      icon: Sparkles,
    },
    {
      num: "3",
      title: "Verify & Pick Up",
      desc: "Answer one hidden question from the finder to unlock pickup details safely.",
      icon: CheckCircle2,
    },
  ];

  return (
    <div className="space-y-14 pb-12">
      {/* Simple Editorial Hero */}
      <section className="border-b border-[#E7E2D8] bg-gradient-to-b from-[#F3EFE6]/70 to-[#FAF8F5] py-14 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#D97706]/30 bg-white px-3.5 py-1 text-xs font-medium text-[#B45309]">
              <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
              <span>AI Lost &amp; Found Assistant</span>
            </span>

            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-[#0F172A] leading-[1.1]">
              Lost something? Found something? Let AI reconnect you safely.
            </h1>

            <p className="text-base sm:text-lg text-[#475569] leading-relaxed max-w-2xl">
              Post what you lost or found in seconds. Our AI compares photos and
              details to find matches, then uses a quick private question to make
              sure items go back to their real owner.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/report/lost"
                className="inline-flex items-center gap-2 rounded-lg bg-[#D97706] px-5 py-3 text-sm font-semibold text-white shadow-xs hover:bg-[#B45309] transition-colors"
              >
                <Search className="h-4 w-4" />
                <span>I Lost Something</span>
              </Link>
              <Link
                href="/report/found"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white shadow-xs hover:bg-[#1E293B] transition-colors"
              >
                <PlusCircle className="h-4 w-4" />
                <span>I Found Something</span>
              </Link>
              <Link
                href="/explore"
                className="inline-flex items-center gap-2 rounded-lg border border-[#E7E2D8] bg-white px-5 py-3 text-sm font-semibold text-[#0F172A] hover:bg-[#F3EFE6] transition-colors"
              >
                <Compass className="h-4 w-4 text-[#475569]" />
                <span>Browse Found Items</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Simple Steps */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <h2 className="font-serif text-3xl font-semibold text-[#0F172A]">
            How it works
          </h2>
          <Link
            href="/auth"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B45309] hover:text-[#0F172A] transition-colors"
          >
            <span>Try instant Demo Mode</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className="rounded-xl border border-[#E7E2D8] bg-white p-6 space-y-3 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-[#D97706]">
                    STEP {step.num}
                  </span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F3EFE6] text-[#0F172A]">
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

      {/* Recent Items */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <h2 className="font-serif text-3xl font-semibold text-[#0F172A]">
            Recently Posted Items
          </h2>
          <Link
            href="/explore"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E2D8] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F3EFE6] transition-colors"
          >
            <span>See All</span>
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
              No items posted yet.
            </p>
            <p className="text-sm text-[#475569] max-w-md mx-auto">
              Post a lost or found item in 30 seconds, or open Demo Mode to try it with sample data.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <Link
                href="/report/lost"
                className="rounded-lg bg-[#D97706] px-4 py-2 text-sm font-semibold text-white"
              >
                I Lost Something
              </Link>
              <Link
                href="/report/found"
                className="rounded-lg bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white"
              >
                I Found Something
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
