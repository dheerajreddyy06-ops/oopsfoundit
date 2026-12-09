import type { Metadata } from "next";
import { JetBrains_Mono, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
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

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "The Lost & Found Detective — AI-Powered Item Recovery",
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
      className={`${newsreader.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#FAF8F5] text-[#0F172A] antialiased flex flex-col">
        <AuthProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <footer className="border-t border-[#E7E2D8] bg-[#F3EFE6]/60 py-8 mt-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-[#475569]">
              <div className="flex items-center gap-2">
                <span className="font-serif text-base font-semibold text-[#0F172A]">
                  The Lost &amp; Found Detective
                </span>
                <span>•</span>
                <span>Privacy-First AI Item Recovery</span>
              </div>
              <p className="text-xs font-mono">
                AI Confidence Is Advisory • Human Verification Required Before Hand-Off
              </p>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
