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

interface VoronoiCellSpec {
  id: string;
  /** Normalized [x, y] vertices matching the 5-shard Facet Voronoi cut layout. */
  points: ReadonlyArray<readonly [number, number]>;
  disperse: React.CSSProperties;
}

/**
 * Inset slightly toward each polygon's centroid so ~14px obsidian seams show
 * cleanly between adjacent smoked-glass shards.
 */
function buildInsetPolygon(
  points: ReadonlyArray<readonly [number, number]>,
  insetAmount = 0.014
) {
  const cx = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  const cy = points.reduce((sum, p) => sum + p[1], 0) / points.length;
  const insetPts = points.map(([x, y]) => {
    const dx = cx - x;
    const dy = cy - y;
    const dist = Math.hypot(dx, dy) || 1;
    return [x + (dx / dist) * insetAmount, y + (dy / dist) * insetAmount] as const;
  });

  const clipPath = `polygon(${insetPts
    .map(([x, y]) => `${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%`)
    .join(", ")})`;

  const svgPoints = insetPts
    .map(([x, y]) => `${(x * 1000).toFixed(1)},${(y * 520).toFixed(1)}`)
    .join(" ");

  return { clipPath, svgPoints };
}

const VORONOI_CELLS: readonly VoronoiCellSpec[] = [
  {
    id: "A",
    points: [
      [0, 0],
      [0.22, 0],
      [0.385, 0.72],
      [0.34, 1],
      [0, 1],
    ],
    disperse: { "--tx": "-75px", "--ty": "-42px", "--rot": "-6deg" } as React.CSSProperties,
  },
  {
    id: "B",
    points: [
      [0.22, 0],
      [0.515, 0],
      [0.48, 0.62],
      [0.385, 0.72],
    ],
    disperse: { "--tx": "-12px", "--ty": "-68px", "--rot": "5deg" } as React.CSSProperties,
  },
  {
    id: "C",
    points: [
      [0.515, 0],
      [0.84, 0],
      [0.716, 0.49],
      [0.48, 0.62],
    ],
    disperse: { "--tx": "48px", "--ty": "-54px", "--rot": "-5deg" } as React.CSSProperties,
  },
  {
    id: "D",
    points: [
      [0.385, 0.72],
      [0.48, 0.62],
      [0.716, 0.49],
      [0.865, 1],
      [0.34, 1],
    ],
    disperse: { "--tx": "22px", "--ty": "78px", "--rot": "6deg" } as React.CSSProperties,
  },
  {
    id: "E",
    points: [
      [0.84, 0],
      [1, 0],
      [1, 1],
      [0.865, 1],
      [0.716, 0.49],
    ],
    disperse: { "--tx": "88px", "--ty": "46px", "--rot": "-7deg" } as React.CSSProperties,
  },
];

/**
 * Facet-inspired 5-shard Voronoi smoked-glass hero for Oops! Found It.
 * Renders diagonal polygonal glass panes, bright hairline bevel rims,
 * lavender cursor glow, 3D slab tilt, and a shatter-to-steps editorial toggle.
 */
export function GlassShardHero({
  totalReports,
  recoveredCount,
  activeCount,
  latestPhotoReport,
}: GlassShardHeroProps) {
  const stageRef = useRef<HTMLElement | null>(null);
  const slabRef = useRef<HTMLDivElement | null>(null);
  const glowLayerRefs = useRef<Array<HTMLDivElement | null>>([]);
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
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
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

      for (const layer of glowLayerRefs.current) {
        if (!layer) continue;
        const r = layer.getBoundingClientRect();
        layer.style.setProperty("--glow-x", `${(clientX - r.left).toFixed(1)}px`);
        layer.style.setProperty("--glow-y", `${(clientY - r.top).toFixed(1)}px`);
        layer.style.setProperty("--glow-opacity", "1");
        layer.style.setProperty(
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
    for (const layer of glowLayerRefs.current) {
      layer?.style.setProperty("--glow-opacity", "0");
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
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12 relative min-h-[540px] flex items-center">
        {/* Desktop 5-Polygon Voronoi Smoked-Glass Slab */}
        <div
          ref={slabRef}
          aria-hidden={showPaper}
          className={`glass-slab w-full ${showPaper ? "pointer-events-none" : ""}`}
        >
          {/* Desktop Angled Voronoi Layer (md+) */}
          <div className="hidden md:block relative w-full h-[500px] rounded-[20px]">
            {VORONOI_CELLS.map((cell, idx) => {
              const { clipPath, svgPoints } = buildInsetPolygon(cell.points);
              return (
                <div
                  key={cell.id}
                  ref={(el) => {
                    glowLayerRefs.current[idx] = el;
                  }}
                  style={{ ...cell.disperse, clipPath }}
                  className={`glass-voronoi-shard glass-shard absolute inset-0 border-0 ${dispersedClass}`}
                >
                  <svg
                    viewBox="0 0 1000 520"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  >
                    <polygon
                      points={svgPoints}
                      fill="none"
                      className="glass-voronoi-rim"
                    />
                  </svg>
                </div>
              );
            })}

            {/* Printed Typography Overlay Across Voronoi Cuts (rides out on shatter) */}
            <div
              className={`relative z-20 h-full p-10 lg:p-12 flex flex-col justify-between pointer-events-none transition-all duration-500 ${
                showPaper
                  ? "opacity-0 invisible scale-95 translate-y-6"
                  : "opacity-100 visible scale-100 translate-y-0"
              }`}
            >
              <div className="grid grid-cols-12 gap-6 items-start">
                <div className="col-span-7 space-y-5 pointer-events-auto">
                  <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#B8B8BE]">
                    AI-powered lost &amp; found
                  </p>
                  <h1
                    id="hero-heading"
                    className="font-[family-name:var(--font-hero)] text-[50px] lg:text-[64px] font-medium tracking-[-0.045em] leading-[0.96] text-[#F2F2F5]"
                  >
                    Lost things,
                    <br />
                    found in glass.
                  </h1>
                  <p className="text-sm lg:text-base text-[#C8C8D0] leading-relaxed max-w-md">
                    Compare visual traits, descriptions, and timing in real time.
                    Private clues encrypted until verified.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Link
                      href="/report/lost"
                      tabIndex={showPaper ? -1 : undefined}
                      className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[6px] bg-[#F4F4F6] text-[#050507] text-sm font-medium hover:bg-[#36D67E] transition-colors"
                    >
                      Report lost item
                    </Link>
                    <Link
                      href="/report/found"
                      tabIndex={showPaper ? -1 : undefined}
                      className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[6px] border border-white/25 bg-[#050507]/60 text-[#F2F2F5] text-sm font-medium hover:bg-white/10 hover:border-white/45 transition-colors"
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
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-2.5 text-sm font-medium text-[#ECECF0] hover:text-white hover:underline underline-offset-4 cursor-pointer"
                    >
                      <span>How it works</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Right Shard Content */}
                <div className="col-span-5 flex flex-col gap-3 pointer-events-auto pl-4">
                  <div className="rounded-[12px] border border-white/15 bg-[#050507]/55 backdrop-blur-sm p-4 space-y-3">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="inline-flex items-center gap-1.5 text-[#C9BEFF]">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>LIVE LEDGER</span>
                      </span>
                      <span className="text-[#36D67E] tabular-nums">
                        {activeCount} active
                      </span>
                    </div>

                    {latestPhotoReport?.imageUrl ? (
                      <div className="relative rounded-[8px] overflow-hidden border border-white/15 h-28">
                        <img
                          src={latestPhotoReport.imageUrl}
                          alt={latestPhotoReport.title}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-[#050507]/85 px-2.5 py-1.5 flex items-center justify-between text-[11px]">
                          <span className="text-white truncate">
                            {latestPhotoReport.title}
                          </span>
                          <span className="font-mono text-[#C8C8D0] shrink-0">
                            {latestPhotoReport.caseNumber}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[#C8C8D0] leading-relaxed">
                        Gemini extracts colors, brand markers, and wear from item
                        photographs automatically.
                      </p>
                    )}

                    <div className="flex items-center justify-between text-[11px] font-mono text-[#B8B8BE] border-t border-white/10 pt-2 tabular-nums">
                      <span>{totalReports} total cases</span>
                      <span>{recoveredCount} returned</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-[10px] border border-white/15 bg-[#050507]/55 p-3">
                      <p className="text-xs font-medium text-[#F2F2F5]">
                        5-Factor AI
                      </p>
                      <p className="text-[11px] text-[#B8B8BE] mt-0.5">
                        Configurable scoring weights
                      </p>
                    </div>
                    <div className="rounded-[10px] border border-white/15 bg-[#050507]/55 p-3">
                      <p className="inline-flex items-center gap-1 text-xs font-medium text-[#F2F2F5]">
                        <Lock className="h-3 w-3 text-[#C9BEFF]" aria-hidden="true" />
                        <span>AES-256-GCM</span>
                      </p>
                      <p className="text-[11px] text-[#B8B8BE] mt-0.5">
                        Sealed ownership clues
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono text-[#B8B8BE] pt-4 border-t border-white/15 pointer-events-auto">
                <span>© Oops! Found It</span>
                <div className="flex items-center gap-4">
                  <Link
                    href="/explore"
                    tabIndex={showPaper ? -1 : undefined}
                    className="inline-flex items-center gap-1 text-[#ECECF0] hover:text-[#36D67E]"
                  >
                    <span>Browse ledger</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                  <span>·</span>
                  <span>Human-confirmed handover</span>
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Responsive Smoked-Glass Cards (< md) */}
          <div className="md:hidden grid grid-cols-1 gap-3.5">
            <div
              className={`glass-shard rounded-[18px] p-6 space-y-5 ${dispersedClass}`}
            >
              <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#B8B8BE]">
                AI-powered lost &amp; found
              </p>
              <p className="font-[family-name:var(--font-hero)] text-4xl font-medium tracking-[-0.04em] leading-[0.98] text-[#F2F2F5]">
                Lost things,
                <br />
                found in glass.
              </p>
              <p className="text-sm text-[#C8C8D0] leading-relaxed">
                Compare visual traits, descriptions, and timing in real time.
                Private clues encrypted until verified.
              </p>
              <div className="flex flex-wrap gap-2.5">
                <Link
                  href="/report/lost"
                  tabIndex={showPaper ? -1 : undefined}
                  className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-[6px] bg-[#F4F4F6] text-[#050507] text-sm font-medium hover:bg-[#36D67E]"
                >
                  Report lost item
                </Link>
                <Link
                  href="/report/found"
                  tabIndex={showPaper ? -1 : undefined}
                  className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-[6px] border border-white/20 bg-white/5 text-[#ECECF0] text-sm font-medium"
                >
                  Report found item
                </Link>
                <button
                  type="button"
                  tabIndex={showPaper ? -1 : undefined}
                  aria-expanded={showPaper}
                  aria-controls="hero-five-steps"
                  onClick={openPaperView}
                  className="inline-flex items-center gap-1 min-h-[44px] px-2 text-sm font-medium text-[#ECECF0] underline underline-offset-4"
                >
                  <span>How it works</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div
              className={`glass-shard rounded-[16px] p-4 flex items-center justify-between text-xs font-mono text-[#B8B8BE] ${dispersedClass}`}
            >
              <span className="text-[#36D67E] tabular-nums">
                {activeCount} active · {totalReports} cases
              </span>
              <Link
                href="/explore"
                tabIndex={showPaper ? -1 : undefined}
                className="inline-flex items-center gap-1 text-[#ECECF0]"
              >
                <span>Browse ledger</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        {/* Shatter-Reveal View: Five-Step Recovery Overview */}
        <div
          id="hero-five-steps"
          aria-hidden={!showPaper}
          className={`absolute inset-0 z-30 px-4 sm:px-6 lg:px-8 py-10 flex flex-col justify-center max-w-4xl mx-auto transition-opacity duration-300 ${
            showPaper
              ? "opacity-100 visible pointer-events-auto"
              : "opacity-0 invisible pointer-events-none"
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
