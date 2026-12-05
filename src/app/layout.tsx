import type { Metadata } from "next";
import { Barlow, Barlow_Condensed, Geist, Geist_Mono, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Lanebook brand type system:
//  - display: Barlow Condensed — tall industrial grotesque inspired by Californian
//    road signage, i.e. literally the lettering of highways. Made for freight.
//  - body:    Barlow — the matching text companion, clean and highly readable.
//  - mono:    IBM Plex Mono — technical tracking/log-data accents (nav, stats, CTAs).
const barlowCond = Barlow_Condensed({
  variable: "--font-display",
  weight: ["500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
});

const barlow = Barlow({
  variable: "--font-body",
  weight: ["400", "500", "600", "700", "800"],
  subsets: ["latin"],
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-mono",
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Lanebook — Freight Operations Platform",
  description:
    "Lanebook runs quoting, booking, carrier tendering, live GPS tracking and proof of delivery as one auditable network under one accountable team.",
  keywords: ["Lanebook", "TMS", "freight", "logistics", "carrier portal", "shipment tracking"],
  authors: [{ name: "Faisal Arslan Khan" }],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${barlowCond.variable} ${barlow.variable} ${plexMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
