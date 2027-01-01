import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "VayuBhoomi — Bengaluru Carbon × Waste Digital Twin",
  description:
    "Interactive 3D digital twin tracking Bengaluru's carbon emission mix, municipal waste-to-methane lifecycle, policy scenarios, AI forecasting, and optimized collection routes.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
