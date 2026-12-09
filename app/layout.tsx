import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { AuthProvider } from "../contexts/AuthContext";
import { ExpenseProvider } from "../contexts/ExpenseContext";
import { ThemeProvider } from "../components/expensi/ThemeProvider";
import { ToastProvider } from "../components/expensi/ToastProvider";

// Self-hosted (SIL Open Font License) so builds never depend on reaching Google Fonts.
const manrope = localFont({ src: "./fonts/manrope-latin.woff2", weight: "400 700", variable: "--font-manrope", display: "swap" });

export const metadata: Metadata = {
  title: "Expensi: split bills and settle up",
  description: "Split shared bills with flatmates, trips and friends, see who owes whom, and settle up in the fewest payments.",
  keywords: ["expense splitting", "bill splitting", "group expenses", "shared bills", "settle up"],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f5f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1210" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={manrope.variable}>
      <body className="min-h-screen bg-background font-sans antialiased">
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <ExpenseProvider>{children}</ExpenseProvider>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
