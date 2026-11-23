import type { Metadata } from "next";
import { initializeTheme } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cliproom | YouTube metadata workspace",
  description: "Browse metadata and download formats from a local YouTube library.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Apply the stored theme before the browser paints the page. */}
        <script dangerouslySetInnerHTML={{ __html: initializeTheme }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
