import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Manrope, Playfair_Display } from "next/font/google";
import {
  MATERIAL_SYMBOLS_STYLESHEET_HREF,
  MaterialSymbolsLink,
} from "@/components/storefront/material-symbols-link";
import { allowsSearchIndexing, noindexRobots, siteOrigin } from "@/lib/seo";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  style: ["normal", "italic"],
  weight: ["400", "500", "600"],
});

const defaultTitle = "EARTHHITTA — Botanical Apothecary";
const defaultDescription =
  "Handcrafted herbal teas, traditional skincare, and botanical rituals from the Western Ghats and Himalayas.";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: defaultTitle,
  description: defaultDescription,
  openGraph: {
    title: defaultTitle,
    description: defaultDescription,
    siteName: "EARTHHITTA",
    type: "website",
  },
  robots: allowsSearchIndexing() ? { index: true, follow: true } : noindexRobots,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${manrope.variable} ${playfair.variable} h-full antialiased`}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* Material Symbols is not in next/font/google; load non-blocking via client media swap. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <MaterialSymbolsLink />
        <noscript>
          {/* eslint-disable-next-line @next/next/no-page-custom-font */}
          <link rel="stylesheet" href={MATERIAL_SYMBOLS_STYLESHEET_HREF} />
        </noscript>
      </head>
      <body className="min-h-full bg-surface font-body text-on-surface">
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
