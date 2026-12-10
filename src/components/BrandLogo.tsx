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
        <span className="font-[family-name:var(--font-hero)] text-lg sm:text-xl font-semibold tracking-tight text-[#F2F2F5]">
          Oops! Found It
        </span>
        {showSubtitle && (
          <span className="text-[9px] font-mono font-medium uppercase tracking-[0.22em] text-[#B8B8BE] mt-0.5">
            Lost &amp; Found
          </span>
        )}
      </span>
    </span>
  );
}
