import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ApplyPilot AI — Analyze, tailor, and apply smarter",
  description:
    "AI resume analysis, role-fit scoring, and tailored resumes — with optional assisted auto-apply.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
