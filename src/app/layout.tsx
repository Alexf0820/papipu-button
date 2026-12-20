import type { Metadata, Viewport } from "next";
import { GeistSans as geistSans } from "geist/font/sans";
import { GeistMono as geistMono } from "geist/font/mono";

import { GA_MEASUREMENT_ID, isGaEnabled } from "@/lib/gtag";
import {
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_OG_SITE_NAME,
  SITE_URL,
} from "@/lib/site";
import { PageViewTracker } from "./components/PageViewTracker";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_NAME,
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: SITE_OG_SITE_NAME,
    type: "website",
    locale: "en",
  },
  twitter: {
    card: "summary",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: SITE_NAME,
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const analytics = process.env.VERCEL_ENV === "production" && isGaEnabled();

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        {analytics ? (
          <>
            <script
              async
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
              suppressHydrationWarning
            />
            <script
              suppressHydrationWarning
              dangerouslySetInnerHTML={{
                __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_MEASUREMENT_ID}',{send_page_view:false,page_referrer:'',page_location:location.origin+(['/info','/contact'].includes(location.pathname)?location.pathname:'/'),page_path:['/info','/contact'].includes(location.pathname)?location.pathname:'/'});`,
              }}
            />
            {/* eslint-disable-next-line @next/next/no-sync-scripts -- analytics helper (gtag 経由) */}
            <script src="/papipu-analytics.js" suppressHydrationWarning />
            <PageViewTracker />
          </>
        ) : null}
      </body>
    </html>
  );
}
