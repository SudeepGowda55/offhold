import type { Metadata, Viewport } from "next";
import { Fira_Code, Readex_Pro, Reem_Kufi } from "next/font/google";
import { OG_IMAGE, SITE } from "@/site";
import { Nav } from "@/ui/nav";
import { Shell } from "@/ui/shell";
import "./globals.css";

const display = Reem_Kufi({ subsets: ["latin", "arabic"], weight: ["500", "700"], variable: "--font-display", display: "swap" });
const body = Readex_Pro({ subsets: ["latin", "arabic"], weight: ["300", "400", "500"], variable: "--font-body", display: "swap" });
const mono = Fira_Code({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} · ${SITE.tagline}`, template: `%s · ${SITE.name}` },
  description: SITE.description,
  alternates: { canonical: "/" },
  openGraph: { title: `${SITE.name} · ${SITE.tagline}`, description: SITE.description, url: "/", siteName: SITE.name, images: [OG_IMAGE], type: "website" },
  twitter: { card: "summary_large_image", title: `${SITE.name} · ${SITE.tagline}`, description: SITE.description, images: [OG_IMAGE.url] },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#c8124a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <Shell>
          <Nav />
          {children}
        </Shell>
      </body>
    </html>
  );
}
