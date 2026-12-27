import type { Metadata } from "next";
import localFont from "next/font/local";
import Nav from "@/components/Nav/Nav";
import EasterEgg from "@/components/EasterEgg/EasterEgg";
import "../styles/globals.scss";

// Polices servies depuis le dépôt (src/app/fonts/, licence OFL jointe), pas
// téléchargées chez Google à chaque build : avec next/font/google, une requête
// ratée vers fonts.googleapis.com ou fonts.gstatic.com fait échouer le build
// (PF-12). Fichiers variables, sous-ensemble latin, tirés de Fontsource 6.0.1.
const fontSans = localFont({
  src: [
    { path: "./fonts/plus-jakarta-sans-latin-wght-normal.woff2", weight: "200 800", style: "normal" },
    { path: "./fonts/plus-jakarta-sans-latin-wght-italic.woff2", weight: "200 800", style: "italic" },
  ],
  variable: "--font-sans",
  display: "swap",
});

const fontMono = localFont({
  src: "./fonts/jetbrains-mono-latin-wght-normal.woff2",
  weight: "100 800",
  style: "normal",
  variable: "--font-mono",
  display: "swap",
});

const BASE_URL = 'https://www.justundev.fr';

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: {
    default: "Just'un Dev — Développeur Full-Stack & Data Viz",
    template: "%s | Just'un Dev",
  },
  description:
    "Développeur freelance Full-Stack TypeScript — Next.js, Node.js, D3.js. E-commerce, sites vitrine, logiciels sur-mesure et data viz.",
  keywords: ['développeur freelance', 'next.js', 'typescript', 'data viz', 'd3.js', 'react', 'node.js', 'fullstack'],
  authors: [{ name: 'Blackstars64', url: BASE_URL }],
  creator: 'Blackstars64',
  openGraph: {
    type: 'website',
    locale: 'fr_FR',
    url: BASE_URL,
    siteName: "Just'un Dev",
    title: "Just'un Dev — Développeur Full-Stack & Data Viz",
    description:
      "Développeur freelance Full-Stack TypeScript — Next.js, Node.js, D3.js. E-commerce, sites vitrine, logiciels sur-mesure et data viz.",
  },
  twitter: {
    card: 'summary_large_image',
    title: "Just'un Dev — Développeur Full-Stack & Data Viz",
    description:
      "Développeur freelance Full-Stack TypeScript — Next.js, Node.js, D3.js. E-commerce, sites vitrine, logiciels sur-mesure et data viz.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className={`${fontSans.variable} ${fontMono.variable}`} data-scroll-behavior="smooth">
      <body>
        <Nav />
        {children}
        <EasterEgg />
      </body>
    </html>
  );
}
