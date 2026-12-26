import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bill Tracker",
  description: "See which household bills still need to be paid.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
