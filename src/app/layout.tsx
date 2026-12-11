import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Newsreader, Plus_Jakarta_Sans, Source_Code_Pro } from "next/font/google";
import { AuthProvider } from "@/components/layout/AuthProvider";
import { Navbar } from "@/components/layout/Navbar";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import { WelcomeTutorialModal } from "@/components/layout/WelcomeTutorialModal";
import { WordmarkFooter } from "@/components/ui/wordmark-footer";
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
            <WordmarkFooter
              name="Oops! Found It"
              legalName="Oops! Found It"
              year={2026}
              description="AI-assisted lost and found connecting owners and finders privately with human-confirmed verification."
              status="AI advisory active · Human verification required"
              navLabel="Footer navigation"
              className="mt-12 border-t border-[var(--ofi-border)]"
              columns={[
                {
                  title: "Platform",
                  links: [
                    { label: "Browse items", href: "/explore" },
                    { label: "Report lost item", href: "/report/lost" },
                    { label: "Report found item", href: "/report/found" },
                  ],
                },
                {
                  title: "Workspace",
                  links: [
                    { label: "Dashboard", href: "/dashboard" },
                    { label: "Sign in / Demo", href: "/auth" },
                    { label: "Tutorial", href: "/tutorial" },
                  ],
                },
                {
                  title: "Safety",
                  links: [
                    { label: "Quick walkthrough", href: "/tutorial#demo-guide-heading" },
                    { label: "Approximate answers", href: "/tutorial#rules-heading" },
                    { label: "Manual approval gate", href: "/tutorial#real-guide-heading" },
                  ],
                },
              ]}
              credit={{ label: "How it works →", href: "/tutorial" }}
            />
          </AuthProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
