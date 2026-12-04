import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TimeFlow Studio — Automated Timer Video & YouTube Platform",
  description:
    "Create customizable countdown timers, render deterministic MP4 videos, generate thumbnails & metadata, and schedule YouTube publications.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#07080d] text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
