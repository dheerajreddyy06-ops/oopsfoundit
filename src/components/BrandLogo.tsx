"use client";

import React from "react";

interface BrandLogoProps {
  showSubtitle?: boolean;
  size?: "sm" | "md";
}

export function BrandLogo({
  showSubtitle = true,
  size = "sm",
}: BrandLogoProps) {
  const iconSize = size === "md" ? "w-10 h-10" : "w-9 h-9";
  return (
    <span className="inline-flex items-center gap-2.5">
      <img
        src="/logo-mark.svg"
        alt="Oops! Found It pin logo"
        className={`${iconSize} shrink-0`}
      />
      <span className="flex flex-col leading-none">
        <span className="font-serif text-xl sm:text-2xl font-medium tracking-tight text-[var(--ofi-ink)]">
          Oops! Found It
        </span>
        {showSubtitle && (
          <span className="text-[9px] font-medium uppercase tracking-[0.22em] text-[var(--ofi-stone)] mt-0.5">
            Lost &amp; Found
          </span>
        )}
      </span>
    </span>
  );
}
