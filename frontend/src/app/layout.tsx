import type { Metadata, Viewport } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import "./globals.css";

/** The interface face. */
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

/** The agreement face: a text serif built for long reading. */
const sourceSerif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "Mutual NDA Creator | Prelegal",
  description: "Fill in the key terms of a Mutual NDA, preview the agreement and download it.",
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${sourceSerif.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-stone-100 font-sans text-stone-900 print:bg-white">
        {children}
      </body>
    </html>
  );
}
