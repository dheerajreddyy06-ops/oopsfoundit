"use client";

/**
 * @module components/home/TestimonialsSection
 * Editorial community testimonials section with custom recovered-item photography,
 * accessible semantics, and subtle GSAP ScrollTrigger stagger animations.
 */
import React, { useRef } from "react";
import Link from "next/link";
import { ArrowRight, Quote } from "lucide-react";
import { ALLOW_MOTION_QUERY, gsap, useGSAP } from "@/lib/gsap";

interface TestimonialItem {
  id: string;
  quote: string;
  author: string;
  initials: string;
  context: string;
  itemRecovered: string;
  imageSrc: string;
  imageAlt: string;
}

const TESTIMONIALS: readonly TestimonialItem[] = [
  {
    id: "headphones-library",
    quote:
      "I left my headphones in the main study hall. Someone had already listed them with two sticker questions—answered roughly in 20 seconds and got them back that evening.",
    author: "Rohan K.",
    initials: "RK",
    context: "Owner · Main Study Hall",
    itemRecovered: "Sony WH-1000XM5",
    imageSrc: "/testimonials/sony-headphones.jpg",
    imageAlt: "Matte black wireless headphones resting on an oak study desk",
  },
  {
    id: "rucksack-station",
    quote:
      "I never had to post my phone number publicly or guess if a claimant was genuine. The private check kept everything protected until I clicked approve.",
    author: "Ananya M.",
    initials: "AM",
    context: "Finder · Central Concourse",
    itemRecovered: "Canvas Backpack",
    imageSrc: "/testimonials/canvas-backpack.jpg",
    imageAlt: "Navy waxed canvas backpack with tan straps on a sunlit campus bench",
  },
  {
    id: "id-wallet-chat",
    quote:
      "Uploaded one quick photo into Detective chat after misplacing my card pouch. It spotted the matching found listing immediately and guided the recovery check.",
    author: "Daniel P.",
    initials: "DP",
    context: "Owner · Student Union",
    itemRecovered: "Transit Card Pouch",
    imageSrc: "/testimonials/transit-pouch.jpg",
    imageAlt: "Olive leather transit card pouch with brass keyring on a cafe table",
  },
];

export function TestimonialsSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(ALLOW_MOTION_QUERY, () => {
        gsap.from(".testimonial-header", {
          y: 12,
          opacity: 0,
          duration: 0.45,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 88%",
            once: true,
          },
        });

        gsap.from(".testimonial-card", {
          y: 16,
          scale: 0.98,
          opacity: 0,
          duration: 0.5,
          stagger: 0.09,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 85%",
            once: true,
          },
        });
      });

      return () => mm.revert();
    },
    { scope: sectionRef }
  );

  return (
    <section
      ref={sectionRef}
      aria-labelledby="testimonials-heading"
      className="pt-10 border-t border-[var(--ofi-border)] space-y-6"
    >
      <div className="testimonial-header flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h2
            id="testimonials-heading"
            className="font-serif text-2xl sm:text-[28px] font-medium text-[var(--ofi-ink)]"
          >
            Trusted recoveries
          </h2>
          <p className="text-sm text-[var(--ofi-stone)]">
            How owners and finders reconnect without clutter or exposed contact details.
          </p>
        </div>

        <Link
          href="/explore"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ofi-secondary-ink)] hover:underline min-h-[44px]"
        >
          <span>Browse active listings</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <ul className="grid grid-cols-1 md:grid-cols-3 gap-6 list-none m-0 p-0">
        {TESTIMONIALS.map((item) => (
          <li key={item.id} className="testimonial-card">
            <article className="group h-full ofi-card overflow-hidden flex flex-col justify-between transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[var(--ofi-outline)]">
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--ofi-oat-low)] border-b border-[var(--ofi-border)]">
                <img
                  src={item.imageSrc}
                  alt={item.imageAlt}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
                <span className="absolute top-3 right-3 rounded-full bg-[var(--ofi-surface)]/92 backdrop-blur-xs border border-[var(--ofi-border)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ofi-ink)] shadow-xs">
                  {item.itemRecovered}
                </span>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <Quote
                    className="h-4 w-4 text-[var(--ofi-secondary-ink)] opacity-80 shrink-0"
                    aria-hidden="true"
                  />
                  <blockquote className="text-sm leading-relaxed text-[var(--ofi-ink)]">
                    &ldquo;{item.quote}&rdquo;
                  </blockquote>
                </div>

                <footer className="flex items-center gap-3 pt-4 border-t border-[var(--ofi-border)]">
                  <span
                    aria-hidden="true"
                    className="h-9 w-9 rounded-full bg-[var(--ofi-primary-container)] text-[var(--ofi-primary-ink)] text-xs font-semibold flex items-center justify-center shrink-0"
                  >
                    {item.initials}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--ofi-ink)] truncate">
                      {item.author}
                    </p>
                    <p className="text-xs text-[var(--ofi-stone)] truncate">
                      {item.context}
                    </p>
                  </div>
                </footer>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}
