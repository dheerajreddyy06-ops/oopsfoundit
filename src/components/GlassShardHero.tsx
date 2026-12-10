"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Lock, Sparkles } from "lucide-react";
import { GLASS_HERO_CONFIG, RECOVERY_FIVE_TERMS } from "@/config/hero";
import type { ItemReport } from "@/types";

interface GlassShardHeroProps {
  totalReports: number;
  recoveredCount: number;
  activeCount: number;
  latestPhotoReport?: ItemReport;
}

const SHARD_DISPERSE_STYLES: Record<string, React.CSSProperties> = {
  hero: { "--tx": "-48px", "--ty": "-28px", "--rot": "-5deg" } as React.CSSProperties,
  preview: { "--tx": "54px", "--ty": "-32px", "--rot": "6deg" } as React.CSSProperties,
  ai: { "--tx": "36px", "--ty": "44px", "--rot": "-4deg" } as React.CSSProperties,
  crypto: { "--tx": "64px", "--ty": "56px", "--rot": "7deg" } as React.CSSProperties,
  footer: { "--tx": "0px", "--ty": "68px", "--rot": "-2deg" } as React.CSSProperties,
};

/**
 * Smoked-glass 5-shard hero inspired by the Facet "Designed in glass" reference.
 * Uses GPU CSS 3D transforms and requestAnimationFrame CSS custom properties with
 * zero runtime WebGL or external script dependencies.
 */
export function GlassShardHero({
  totalReports,
  recoveredCount,
  activeCount,
  latestPhotoReport,
}: GlassShardHeroProps) {
  const stageRef = useRef<HTMLElement | null>(null);
  const slabRef = useRef<HTMLDivElement | null>(null);
  const shardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const rafRef = useRef<number | null>(null);
  const howItWorksBtnRef = useRef<HTMLButtonElement | null>(null);
  const backBtnRef = useRef<HTMLButtonElement | null>(null);

  const [showPaper, setShowPaper] = useState(false);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && showPaper) {
        setShowPaper(false);
        setTimeout(() => howItWorksBtnRef.current?.focus(), 40);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showPaper]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  function openPaperView() {
    setShowPaper(true);
    setTimeout(() => backBtnRef.current?.focus(), 60);
  }

  function closePaperView() {
    setShowPaper(false);
    setTimeout(() => howItWorksBtnRef.current?.focus(), 60);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    if (showPaper || e.pointerType !== "mouse") return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const clientX = e.clientX;
    const clientY = e.clientY;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);

    rafRef.current = requestAnimationFrame(() => {
      const stage = stageRef.current;
      const slab = slabRef.current;
      if (!stage || !slab) return;

      const stageRect = stage.getBoundingClientRect();
      const nx = ((clientX - stageRect.left) / Math.max(stageRect.width, 1)) * 2 - 1;
      const ny = ((clientY - stageRect.top) / Math.max(stageRect.height, 1)) * 2 - 1;

      const tiltY = nx * GLASS_HERO_CONFIG.maxTiltYDeg - 1;
      const tiltX = -ny * GLASS_HERO_CONFIG.maxTiltXDeg + 0.6;
      slab.style.setProperty("--tilt-x", `${tiltX.toFixed(2)}deg`);
      slab.style.setProperty("--tilt-y", `${tiltY.toFixed(2)}deg`);

      for (const shard of shardRefs.current) {
        if (!shard) continue;
        const r = shard.getBoundingClientRect();
        shard.style.setProperty("--glow-x", `${(clientX - r.left).toFixed(1)}px`);
        shard.style.setProperty("--glow-y", `${(clientY - r.top).toFixed(1)}px`);
        shard.style.setProperty("--glow-opacity", "1");
        shard.style.setProperty(
          "--glow-radius",
          `${GLASS_HERO_CONFIG.glowRadiusPx}px`
        );
      }
    });
  }

  function handlePointerLeave() {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    const slab = slabRef.current;
    if (slab) {
      slab.style.setProperty("--tilt-x", "0.6deg");
      slab.style.setProperty("--tilt-y", "-1deg");
    }
    for (const shard of shardRefs.current) {
      shard?.style.setProperty("--glow-opacity", "0");
    }
  }

  const dispersedClass = showPaper ? "glass-shard-dispersed" : "";

  return (
    <section
      ref={stageRef}
      aria-labelledby="hero-heading"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="glass-stage relative w-full border-b border-white/10 overflow-hidden"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 relative min-h-[540px] flex items-center">
        {/* Main 5-Shard Smoked-Glass Slab */}
        <div
          ref={slabRef}
          aria-hidden={showPaper}
          className={`glass-slab w-full grid grid-cols-1 lg:grid-cols-12 gap-3.5 ${
            showPaper ? "pointer-events-none" : ""
          }`}
        >
          {/* Shard A — Primary Hero */}
          <div
            ref={(el) => {
              shardRefs.current[0] = el;
            }}
            style={SHARD_DISPERSE_STYLES.hero}
            className={`glass-shard lg:col-span-7 lg:row-span-2 rounded-[20px] p-7 sm:p-10 flex flex-col justify-between gap-8 ${dispersedClass}`}
          >
            <div className="space-y-5 relative z-10">
              <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#B8B8BE]">
                AI-powered lost &amp; found
              </p>

              <h1
                id="hero-heading"
                className="font-[family-name:var(--font-hero)] text-[40px] sm:text-[52px] lg:text-[58px] font-medium tracking-[-0.045em] leading-[0.97] text-[#ECECF0]"
              >
                Lost things,
                <br />
                found in glass.
              </h1>

              <p className="text-sm sm:text-base text-[#C8C8D0] leading-relaxed max-w-lg">
                Compare visual clues, descriptions, and timing in real time.
                Private verification, human-confirmed handover.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 relative z-10 pt-2">
              <Link
                href="/report/lost"
                tabIndex={showPaper ? -1 : undefined}
                className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[6px] bg-[#F4F4F6] text-[#050507] text-sm font-medium hover:bg-[#36D67E] hover:text-[#050507] transition-colors"
              >
                Report lost item
              </Link>
              <Link
                href="/report/found"
                tabIndex={showPaper ? -1 : undefined}
                className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[6px] border border-white/20 bg-white/5 text-[#ECECF0] text-sm font-medium hover:bg-white/10 hover:border-white/35 transition-colors"
              >
                Report found item
              </Link>
              <button
                ref={howItWorksBtnRef}
                type="button"
                tabIndex={showPaper ? -1 : undefined}
                aria-expanded={showPaper}
                aria-controls="hero-five-steps"
                onClick={openPaperView}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-2.5 text-sm font-medium text-[#E2E2E8] hover:text-white hover:underline underline-offset-4 cursor-pointer"
              >
                <span>How it works</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Shard B — Top-Right Live Snapshot */}
          <div
            ref={(el) => {
              shardRefs.current[1] = el;
            }}
            style={SHARD_DISPERSE_STYLES.preview}
            className={`glass-shard lg:col-span-5 rounded-[20px] p-5 sm:p-6 flex flex-col justify-between gap-4 min-h-[220px] ${dispersedClass}`}
          >
            <div className="flex items-center justify-between gap-2 relative z-10">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#B8B8BE]">
                <Sparkles className="h-3.5 w-3.5 text-[#C9BEFF]" aria-hidden="true" />
                <span>Live community ledger</span>
              </span>
              <span className="font-mono text-xs text-[#36D67E] tabular-nums">
                {activeCount} active
              </span>
            </div>

            {latestPhotoReport?.imageUrl ? (
              <div className="relative rounded-[12px] overflow-hidden border border-white/15 bg-[#0D0D10] h-36 z-10">
                <img
                  src={latestPhotoReport.imageUrl}
                  alt={latestPhotoReport.title}
                  className="w-full h-full object-cover opacity-90"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#050507]/90 via-[#050507]/55 to-transparent px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-white truncate">
                    {latestPhotoReport.title}
                  </span>
                  <span className="font-mono text-[11px] text-[#C8C8D0] shrink-0">
                    {latestPhotoReport.caseNumber}
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-[12px] border border-white/10 bg-[#0D0D11]/80 p-4 space-y-2 relative z-10">
                <p className="font-[family-name:var(--font-hero)] text-base font-medium text-[#ECECF0]">
                  Visual clue extraction
                </p>
                <p className="text-xs text-[#C8C8D0] leading-relaxed">
                  Upload any photo to detect primary colors, brand markers, and
                  surface wear while keeping private verification clues sealed.
                </p>
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-[#B8B8BE] pt-1 border-t border-white/10 relative z-10 tabular-nums">
              <span>{totalReports} total logged cases</span>
              <span>{recoveredCount} verified returns</span>
            </div>
          </div>

          {/* Shard C & D — Mid-Right Split Glass Tiles */}
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div
              ref={(el) => {
                shardRefs.current[2] = el;
              }}
              style={SHARD_DISPERSE_STYLES.ai}
              className={`glass-shard rounded-[20px] p-5 flex flex-col justify-between gap-2 ${dispersedClass}`}
            >
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#B8B8BE] relative z-10">
                Scoring engine
              </span>
              <div className="relative z-10 space-y-1">
                <p className="font-[family-name:var(--font-hero)] text-lg font-medium text-[#ECECF0]">
                  5-Factor AI
                </p>
                <p className="text-xs text-[#C8C8D0] leading-relaxed">
                  Visual, text, category, place &amp; time weights.
                </p>
              </div>
            </div>

            <div
              ref={(el) => {
                shardRefs.current[3] = el;
              }}
              style={SHARD_DISPERSE_STYLES.crypto}
              className={`glass-shard rounded-[20px] p-5 flex flex-col justify-between gap-2 ${dispersedClass}`}
            >
              <span className="inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-wider text-[#B8B8BE] relative z-10">
                <Lock className="h-3 w-3 text-[#C9BEFF]" aria-hidden="true" />
                <span>Private clues</span>
              </span>
              <div className="relative z-10 space-y-1">
                <p className="font-[family-name:var(--font-hero)] text-lg font-medium text-[#ECECF0]">
                  AES-256-GCM
                </p>
                <p className="text-xs text-[#C8C8D0] leading-relaxed">
                  Hidden answers sealed until finder approves.
                </p>
              </div>
            </div>
          </div>

          {/* Shard E — Bottom Hairline Status Slab */}
          <div
            ref={(el) => {
              shardRefs.current[4] = el;
            }}
            style={SHARD_DISPERSE_STYLES.footer}
            className={`glass-shard lg:col-span-12 rounded-[16px] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-[#B8B8BE] ${dispersedClass}`}
          >
            <span className="relative z-10">© Oops! Found It</span>
            <div className="flex flex-wrap items-center gap-4 relative z-10">
              <Link
                href="/explore"
                tabIndex={showPaper ? -1 : undefined}
                className="inline-flex items-center gap-1 text-[#ECECF0] hover:text-[#36D67E] transition-colors"
              >
                <span>Browse ledger</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
              <span className="hidden sm:inline text-white/20">|</span>
              <span>Gemini Vision · Human-Confirmed</span>
            </div>
          </div>
        </div>

        {/* Shatter-Reveal View: Five-Step Recovery Overview */}
        <div
          id="hero-five-steps"
          aria-hidden={!showPaper}
          className={`absolute inset-0 px-4 sm:px-6 lg:px-8 py-10 flex flex-col justify-center max-w-4xl mx-auto transition-opacity duration-300 ${
            showPaper
              ? "opacity-100 pointer-events-auto"
              : "opacity-0 pointer-events-none"
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-start gap-8 md:gap-12">
            <div className="shrink-0">
              <button
                ref={backBtnRef}
                type="button"
                tabIndex={showPaper ? undefined : -1}
                onClick={closePaperView}
                className="glass-sliver inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-[10px] text-xs font-medium text-white hover:text-[#C9BEFF] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>
            </div>

            <div className="space-y-5 max-w-xl">
              <h2 className="font-[family-name:var(--font-hero)] text-2xl sm:text-3xl font-medium tracking-[-0.022em] text-white">
                Item recovery, in five steps.
              </h2>
              <ol className="space-y-3.5 text-sm leading-relaxed text-[#C8C8D0]">
                {RECOVERY_FIVE_TERMS.map((item) => (
                  <li key={item.term}>
                    <strong className="font-medium text-white">
                      {item.term}
                    </strong>{" "}
                    — {item.description}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
