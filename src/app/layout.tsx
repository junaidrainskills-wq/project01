import type { Metadata } from "next";
import { DM_Sans, Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import ClickSpark from "@/components/ClickSpark";
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Smart Habit Tracker",
  description:
    "Daily habit tracker with streaks, smart insights, and Supabase auth.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${plusJakartaSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ClickSpark
          sparkColor={["#1c6b47", "#3a8f65", "#d99b26"]}
          sparkSize={9}
          sparkRadius={22}
          sparkCount={8}
          duration={420}
          easing="ease-out"
          shape="line"
          className="flex min-h-screen flex-col"
        >
          {children}
        </ClickSpark>
      </body>
    </html>
  );
}
