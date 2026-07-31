import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FRIDAY — AI Assistant",
  description: "FRIDAY Autonomous Executive Assistant",
};

export default function RootLayout({
  children,
  }: Readonly<{
    children: React.ReactNode;
  }>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#f5f5f5] text-[#0c0a09] font-sans">
        {children}
      </body>
    </html>
  );
}
