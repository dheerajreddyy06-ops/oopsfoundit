import type { Metadata } from "next";
import Link from "next/link";
import {
  Inter,
  Newsreader,
  Plus_Jakarta_Sans,
  Source_Code_Pro,
} from "next/font/google";
import { AuthProvider } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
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

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${plusJakarta.variable} ${inter.variable} ${sourceCodePro.variable}`}
    >
      <body className="min-h-screen bg-[#FAF8F4] text-[#1F1E1B] font-sans antialiased flex flex-col">
        <AuthProvider>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[6px] focus:bg-[#2D4A3E] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
          >
            Skip to main content
          </a>
          <Navbar />
          <main id="main-content" className="flex-1">
            {children}
          </main>
          <footer className="bg-[#FAF8F4] border-t border-[#E4DFD3] py-6 mt-12">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#5C5850]">
              <span>Oops! Found It · Thoughtful AI-assisted item recovery</span>
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  href="/explore"
                  className="hover:text-[#1F1E1B] transition-colors"
                >
                  Explore
                </Link>
                <Link
                  href="/report/lost"
                  className="hover:text-[#1F1E1B] transition-colors"
                >
                  Report item
                </Link>
                <Link
                  href="/dashboard"
                  className="hover:text-[#1F1E1B] transition-colors"
                >
                  Dashboard
                </Link>
                <span className="hidden sm:inline text-[#E4DFD3]">|</span>
                <span className="font-mono text-[#5C5850]">
                  AI advisory only · Human verification required
                </span>
              </div>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
