import type { Metadata } from "next";
import Link from "next/link";
import { Newsreader, Plus_Jakarta_Sans, Source_Code_Pro } from "next/font/google";
import { AuthProvider } from "@/components/layout/AuthProvider";
import { Navbar } from "@/components/layout/Navbar";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import { WelcomeTutorialModal } from "@/components/layout/WelcomeTutorialModal";
import { THEME_STORAGE_KEY } from "@/utils/theme";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const sourceCodePro = Source_Code_Pro({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-source-code-pro",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Oops! Found It — AI-Powered Lost & Found",
  description:
    "Connect lost belongings with found reports using Gemini visual analysis, explainable matching, and private ownership verification.",
};

const THEME_INIT_SCRIPT = `(function(){try{var k='${THEME_STORAGE_KEY}';var s=window.localStorage.getItem(k);var d=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches;var m=(s==='light'||s==='dark')?s:(d?'dark':'light');var r=document.documentElement;r.setAttribute('data-theme',m);if(m==='dark'){r.classList.add('dark');}else{r.classList.remove('dark');}r.style.colorScheme=m;}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${newsreader.variable} ${plusJakarta.variable} ${sourceCodePro.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[var(--ofi-bg)] text-[var(--ofi-ink)] font-sans antialiased flex flex-col">
        <ThemeProvider>
          <AuthProvider>
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[6px] focus:bg-[var(--ofi-primary)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
            >
              Skip to main content
            </a>
            <Navbar />
            <WelcomeTutorialModal />
            <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
              {children}
            </main>
            <footer className="bg-[var(--ofi-bg)] border-t border-[var(--ofi-border)] py-6 mt-12">
              <div className="w-full px-4 sm:px-6 lg:px-10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--ofi-stone)]">
                <span>Oops! Found It · Thoughtful AI-assisted item recovery</span>
                <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4">
                  <Link
                    href="/explore"
                    className="hover:text-[var(--ofi-ink)] transition-colors"
                  >
                    Explore
                  </Link>
                  <Link
                    href="/report/lost"
                    className="hover:text-[var(--ofi-ink)] transition-colors"
                  >
                    Report item
                  </Link>
                  <Link
                    href="/dashboard"
                    className="hover:text-[var(--ofi-ink)] transition-colors"
                  >
                    Dashboard
                  </Link>
                  <Link
                    href="/tutorial"
                    className="hover:text-[var(--ofi-ink)] transition-colors"
                  >
                    Tutorial
                  </Link>
                  <span className="hidden sm:inline text-[var(--ofi-border)]" aria-hidden="true">|</span>
                  <span className="font-mono text-[var(--ofi-stone)]">
                    AI advisory only · Human verification required
                  </span>
                </nav>
              </div>
            </footer>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
