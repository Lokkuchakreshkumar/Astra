import { Inter_Tight, Geist_Mono, Geist } from "next/font/google";
import "./globals.css";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
  display: "swap",
});

const interTight = Inter_Tight({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata = {
  title: "Astra — The Secure Agent Harness & Sovereign AI Runtime",
  description:
    "Astra is a security-controlled execution runtime for AI agents across browsers, files, code, and enterprise data with interchangeable Cloud and Sovereign Local models.",
  keywords: [
    "AI Agent Harness",
    "Sovereign AI Runtime",
    "Agent Security",
    "Context Firewall",
    "PII Redaction",
    "Model Gateway",
    "Sandboxed Execution",
  ],
  authors: [{ name: "Astra Core Team" }],
  openGraph: {
    title: "Astra — Secure Agent Harness",
    description:
      "A security-controlled execution layer for AI agents that see, think, and act on your computer and enterprise knowledge.",
    type: "website",
  },
  icons: {
    icon: "/images/icon.png",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${interTight.variable} ${geistMono.variable} ${geist.variable}`}>
      <body className="min-h-screen bg-[#f6f6f6] text-foreground antialiased selection:bg-primary/15 selection:text-primary">
        {children}
      </body>
    </html>
  );
}
