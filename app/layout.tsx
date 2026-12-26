import type { Metadata, Viewport } from "next";
import { Inter, Outfit, Fredoka, Modak } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import RootLayoutClient from "./RootLayoutClient";
import AdSenseScript from "@/components/AdSenseScript";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit" });
const fredoka = Fredoka({ subsets: ["latin"], variable: "--font-bubble" });
const modak = Modak({ weight: "400", subsets: ["latin"], variable: "--font-bubble-fallback" });
const meila = localFont({
  src: "./fonts/MeilaSolid.otf",
  variable: "--font-bubble-chunky",
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || "https://klozet.es";
const SITE_TITLE = "Klozet — La Red Social de Moda, Inspo Outfits & Armario Virtual con IA";
const SITE_DESCRIPTION = "Únete a Klozet, la red social de moda donde compartir tus outfits diarios, descubrir inspiración estilo Pinterest, digitalizar tu ropa y crear looks con estilismo IA.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Klozet | Red Social de Moda, Outfits & Inspo",
    template: "%s | Klozet"
  },
  description: SITE_DESCRIPTION,
  applicationName: "Klozet",
  authors: [{ name: "Klozet Team", url: SITE_URL }],
  generator: "Next.js",
  keywords: [
    "red social de moda",
    "red social de outfits",
    "red social de ropa",
    "comunidad de moda",
    "compartir outfits",
    "inspo outfits",
    "pinterest de moda",
    "pinterest de outfits",
    "ootd espana",
    "outfit of the day app",
    "Klozet",
    "klozet app",
    "klozet red social",
    "streetwear espana",
    "lookbook digital",
    "tendencias de moda",
    "armario virtual",
    "armario digital",
    "combinar ropa con IA",
    "estilista personal IA",
    "Kloe IA",
    "fashion social network",
    "fashion community",
    "digital closet"
  ],
  referrer: "origin-when-cross-origin",
  creator: "Klozet",
  publisher: "Klozet",
  formatDetection: {
    email: false,
    address: false,
    telephone: false
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: "Klozet — Red Social de Moda",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Klozet - Tu armario digital con estilista IA"
      }
    ],
    locale: "es_ES",
    type: "website"
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/og-image.png"],
    creator: "@klozet_ai"
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1
    }
  },
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.png", type: "image/png" },
      { url: "/kloe-blink-open.png", type: "image/png" }
    ],
    shortcut: ["/favicon.png"],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }
    ]
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Klozet"
  },
  category: "fashion",
  other: {
    "google-adsense-account": "ca-pub-4628313000953034"
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#111113" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Clean, policy-compliant JSON-LD Structured Data (Organization, WebSite, SoftwareApplication)
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "@id": `${SITE_URL}/#app`,
        "name": "Klozet",
        "alternateName": ["Klozet App", "Klozet — Armario Virtual con IA", "Klozet Red Social"],
        "url": SITE_URL,
        "applicationCategory": "LifestyleApplication",
        "operatingSystem": "iOS, Web",
        "description": SITE_DESCRIPTION,
        "image": `${SITE_URL}/og-image.png`,
        "screenshot": `${SITE_URL}/og-image.png`,
        "inLanguage": ["es", "en", "fr", "de", "it", "pt"],
        "offers": {
          "@type": "Offer",
          "price": "0",
          "priceCurrency": "EUR"
        },
        "publisher": {
          "@id": `${SITE_URL}/#organization`
        },
        "featureList": [
          "Armario virtual inteligente con recorte automático de prendas",
          "Estilista personal con IA (Kloe) para outfits diarios y maletas de viaje",
          "Calendario de outfits con previsión meteorológica y rachas",
          "Creador interactivo de looks y comunidad de inspiración de moda"
        ]
      },
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        "name": "Klozet",
        "url": SITE_URL,
        "email": "klozet.enterprise@gmail.com",
        "logo": {
          "@type": "ImageObject",
          "url": `${SITE_URL}/klozet-logo-dark.png`,
          "width": 500,
          "height": 500,
          "caption": "Klozet Logo"
        },
        "contactPoint": {
          "@type": "ContactPoint",
          "contactType": "customer support",
          "email": "klozet.enterprise@gmail.com",
          "availableLanguage": ["Spanish", "English"]
        },
        "sameAs": [
          "https://instagram.com/klozet.ai",
          "https://tiktok.com/@klozet.ai"
        ]
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        "url": SITE_URL,
        "name": "Klozet",
        "description": SITE_DESCRIPTION,
        "inLanguage": "es-ES",
        "publisher": {
          "@id": `${SITE_URL}/#organization`
        }
      }
    ]
  };

  return (
    <html lang="es" suppressHydrationWarning translate="no" className="notranslate">
      <body className={`${inter.variable} ${outfit.variable} ${fredoka.variable} ${modak.variable} ${meila.variable} antialiased bg-[var(--background)] text-[var(--foreground)]`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <AdSenseScript />
        <RootLayoutClient>{children}</RootLayoutClient>
      </body>
    </html>
  );
}
