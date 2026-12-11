import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"] });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "SME Utility Guardian", template: "%s · SME Utility Guardian" },
  description:
    "Your business. Your utilities. Your peace of mind. An AI operations assistant for South African small businesses, powered by Grok.",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#101B2D" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-ZA" className={`${jakarta.variable} ${jetbrains.variable} h-full`}>
      <body className="min-h-full">
        {children}
        <Toaster position="top-right" richColors closeButton toastOptions={{ className: "font-sans" }} />
      </body>
    </html>
  );
}
