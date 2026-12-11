"use client";

import * as React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const tap =
  "max-md:inline-flex max-md:min-h-11 max-md:items-center pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center";
const serif = "var(--font-display, var(--font-serif, ui-serif, Georgia, serif))";

export type FooterColumn = {
  title: string;
  links: { label: string; href: string }[];
};

export interface WordmarkFooterProps extends React.HTMLAttributes<HTMLElement> {
  /** The product name: the wordmark top left and the large name at the bottom. */
  name: string;
  /** The name in the copyright line. */
  legalName?: string;
  year: number;
  description?: string;
  email?: string;
  /** A short status line next to a green dot, such as "All systems normal". */
  status?: string;
  /** What screen readers call the footer navigation. */
  navLabel?: string;
  columns: FooterColumn[];
  /** A small link at the end of the bottom line. */
  credit?: { label: string; href: string };
}

function FooterNavLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} className={className}>
      {children}
    </a>
  );
}

/**
 * A footer with a short description, link columns that fold on phones, and the product name set large,
 * fading into the background.
 */
export function WordmarkFooter({
  name,
  legalName,
  year,
  description,
  email,
  status,
  navLabel = "Footer",
  columns,
  credit,
  className,
  ...props
}: WordmarkFooterProps) {
  return (
    <footer
      className={cn(
        "relative overflow-hidden bg-background text-foreground",
        className
      )}
      {...props}
    >
      <div className="grid w-full gap-12 px-4 sm:px-6 lg:px-10 pt-14 pb-10 max-md:gap-6 max-md:pt-10 max-md:pb-6 md:grid-cols-12">
        <div className="md:col-span-5">
          <span
            className="block text-[25px] leading-none tracking-[-0.02em]"
            style={{ fontFamily: serif, fontWeight: 380 }}
          >
            {name}
          </span>
          {description && (
            <p className="mt-4 max-w-[320px] text-[14px] leading-[22px] text-muted-foreground">
              {description}
            </p>
          )}
          {status && (
            <p className="mt-6 inline-flex items-center gap-2 text-[13px] text-muted-foreground">
              <span
                className="size-2 rounded-full bg-emerald-500 dark:bg-emerald-400"
                aria-hidden="true"
              />
              {status}
            </p>
          )}
        </div>

        <nav
          aria-label={navLabel}
          className="grid grid-cols-2 gap-8 max-md:hidden md:col-span-6 md:col-start-7 lg:grid-cols-3"
        >
          {columns.map((col) => (
            <div key={col.title}>
              <p className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                {col.title}
              </p>
              <ul className="mt-4 grid gap-2.5 pointer-coarse:mt-2 pointer-coarse:gap-0 list-none m-0 p-0">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <FooterNavLink
                      href={l.href}
                      className={cn(
                        "text-[14px] text-muted-foreground transition-colors hover:text-foreground",
                        tap
                      )}
                    >
                      {l.label}
                    </FooterNavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        {/* Phones: each column folds away; tap a heading to open it */}
        <nav aria-label={`${navLabel} (mobile)`} className="-mx-4 grid gap-1 md:hidden">
          {columns.map((col) => (
            <details
              key={col.title}
              className="group rounded-2xl open:bg-foreground/[0.03]"
            >
              <summary className="flex h-14 cursor-pointer list-none items-center justify-between px-4 [&::-webkit-details-marker]:hidden">
                <span className="font-mono text-[12px] tracking-[0.14em] text-muted-foreground uppercase">
                  {col.title}
                </span>
                <Plus
                  className="size-4 text-muted-foreground transition-transform duration-300 group-open:rotate-45 motion-reduce:transition-none"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </summary>
              <ul className="px-4 pb-3 list-none m-0">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <FooterNavLink
                      href={l.href}
                      className="block py-3 text-[15px] text-muted-foreground"
                    >
                      {l.label}
                    </FooterNavLink>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </nav>
      </div>

      <div className="flex w-full flex-col gap-2 px-4 sm:px-6 lg:px-10 pb-6 text-[13px] text-muted-foreground sm:flex-row sm:items-center sm:gap-6">
        <p className="font-mono tabular-nums m-0">
          © {year} {legalName ?? name}
        </p>
        {email && (
          <a href={`mailto:${email}`} className={cn("hover:text-foreground", tap)}>
            {email}
          </a>
        )}
        {credit && (
          <FooterNavLink
            href={credit.href}
            className={cn("hover:text-foreground sm:ml-auto", tap)}
          >
            {credit.label}
          </FooterNavLink>
        )}
      </div>

      {/* The product name set large across the bottom, fading into the background */}
      <p
        aria-hidden="true"
        className="pointer-events-none -mb-[0.18em] text-center whitespace-nowrap text-[clamp(44px,11.5vw,180px)] max-md:text-[12vw] leading-[0.92] tracking-[-0.04em] text-transparent select-none [background-clip:text] [-webkit-background-clip:text] [background-image:linear-gradient(to_bottom,color-mix(in_oklab,var(--color-primary)_32%,transparent),transparent_85%)] m-0"
        style={{ fontFamily: serif, fontWeight: 340 }}
      >
        {name}
      </p>
    </footer>
  );
}

export default WordmarkFooter;
