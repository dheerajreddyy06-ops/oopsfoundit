"use client";

/**
 * @module app/page
 * Calm, streamlined landing overview featuring direct lost/found entry points,
 * the interactive Detective Assistant, and smooth community testimonials.
 */
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LostAndFoundChatbot } from "@/components/chat/LostAndFoundChatbot";
import { TestimonialsSection } from "@/components/home/TestimonialsSection";
import { useTheme } from "@/components/layout/ThemeProvider";
import { RectangleButtons } from "@/components/ui/rectangle-buttons";
import { PAGINATION } from "@/config/limits";
import { ALLOW_MOTION_QUERY, gsap, useGSAP } from "@/lib/gsap";
import { listPublicReports } from "@/services/data-client";
import type { ItemReport } from "@/types";

export default function LandingPage() {
  const { theme } = useTheme();
  const pageRef = useRef<HTMLDivElement>(null);
  const [reports, setReports] = useState<ItemReport[]>([]);

  useEffect(() => {
    let active = true;
    listPublicReports(PAGINATION.explorePageSize)
      .then((items) => {
        if (active) setReports(items);
      })
      .catch(() => {
        // Keep chat usable even if initial catalog fetch fails
      });
    return () => {
      active = false;
    };
  }, []);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(ALLOW_MOTION_QUERY, () => {
        gsap.from(".hero-stagger", {
          y: 12,
          opacity: 0,
          duration: 0.48,
          stagger: 0.06,
          ease: "power2.out",
          clearProps: "transform,opacity",
        });

        gsap.from(".hero-chat-panel", {
          y: 14,
          opacity: 0,
          duration: 0.52,
          delay: 0.1,
          ease: "power2.out",
          clearProps: "transform,opacity",
        });
      });

      return () => mm.revert();
    },
    { scope: pageRef }
  );

  return (
    <div
      ref={pageRef}
      className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-12 space-y-14"
    >
      {/* Hero + Interactive Detective Assistant */}
      <section
        aria-labelledby="hero-heading"
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start"
      >
        <div className="lg:col-span-6 flex flex-col gap-6 pt-2">
          <div className="flex flex-col gap-3.5">
            <h1
              id="hero-heading"
              className="hero-stagger font-serif text-[34px] sm:text-[42px] lg:text-[46px] font-medium tracking-tight text-[var(--ofi-ink)] leading-[1.1] text-balance"
            >
              Lost it? Found it? Recover it safely.
            </h1>
            <p className="hero-stagger text-base text-[var(--ofi-stone)] leading-relaxed max-w-lg">
              Post what you lost, log what you found with 2+ private questions,
              or chat with the Detective right here to match and verify ownership.
            </p>
          </div>

          <div className="hero-stagger -ml-4 flex flex-wrap items-center gap-1 sm:gap-2">
            <RectangleButtons
              variant="dot-border-button"
              mode={theme === "dark" ? "dark" : "light"}
              hue={0}
              saturation={1.0}
              brightness={1.0}
              href="/report/lost"
              label="I lost an item"
            />
            <RectangleButtons
              variant="dot-border-button"
              mode={theme === "dark" ? "dark" : "light"}
              hue={0}
              saturation={1.0}
              brightness={1.0}
              href="/report/found"
              label="I found an item"
            />
            <Link
              href="/explore"
              className="inline-flex items-center gap-1 min-h-[44px] px-2 text-sm font-medium text-[var(--ofi-secondary-ink)] hover:underline whitespace-nowrap"
            >
              <span>Browse all</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <ol
            aria-label="How it works"
            className="hero-stagger pt-5 border-t border-[var(--ofi-border)] grid grid-cols-1 sm:grid-cols-3 gap-3 list-none m-0 p-0 text-xs text-[var(--ofi-stone)]"
          >
            <li>
              <strong className="text-[var(--ofi-ink)] font-medium">1.</strong>{" "}
              Post or upload photo
            </li>
            <li>
              <strong className="text-[var(--ofi-ink)] font-medium">2.</strong>{" "}
              Answer 2+ clues
            </li>
            <li>
              <strong className="text-[var(--ofi-ink)] font-medium">3.</strong>{" "}
              Approve pickup
            </li>
          </ol>
        </div>

        <div className="hero-chat-panel lg:col-span-6">
          <LostAndFoundChatbot
            reports={reports}
            onReportCreated={(created) =>
              setReports((prev) => [
                created,
                ...prev.filter((r) => r.id !== created.id),
              ])
            }
            onReportUpdated={(reportId, imageUrl, extractedAttributes) =>
              setReports((prev) =>
                prev.map((r) =>
                  r.id === reportId
                    ? {
                        ...r,
                        imageUrl,
                        ...(extractedAttributes ? { extractedAttributes } : {}),
                        updatedAt: new Date().toISOString(),
                      }
                    : r
                )
              )
            }
            onReportsRemoved={(ids) =>
              setReports((prev) => prev.filter((r) => !ids.includes(r.id)))
            }
          />
        </div>
      </section>

      <TestimonialsSection />
    </div>
  );
}
