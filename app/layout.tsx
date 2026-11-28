import type { Metadata } from "next";
import { ThemeProvider } from "next-themes";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cliproom | YouTube metadata workspace",
  description:
    "Browse metadata and download formats from a local YouTube library.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableColorScheme={false}
          storageKey="yt-next:theme"
        >
          <TooltipProvider delay={250}>{children}</TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
