import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { AppProviders } from "@/components/providers/AppProviders";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "NIS-IAMS | Integrated Administrative Management System",
    template: "%s | NIS-IAMS — Nigeria Immigration Service",
  },
  description:
    "Official Nigeria Immigration Service Integrated Administrative Management System — Enterprise Central Access, Single Sign-On, Application Registry and Integration Platform.",
  icons: {
    icon: "/images/nis-logo.png",
    shortcut: "/images/nis-logo.png",
    apple: "/images/nis-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body
        className="min-h-screen bg-[#F7F9F7] font-sans text-[#10241A] antialiased"
        suppressHydrationWarning
      >
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
