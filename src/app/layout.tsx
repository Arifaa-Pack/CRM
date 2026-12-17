import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { MotionPreferences } from "@/components/MotionPreferences";
import { Toaster } from "@/components/Toaster";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Arifaa CRM",
  description: "Arifaa Pack sales CRM",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <MotionPreferences>
          {children}
          <Toaster />
        </MotionPreferences>
      </body>
    </html>
  );
}
