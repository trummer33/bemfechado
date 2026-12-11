/**
 * Layout raiz: fontes, SEO e JSON-LD do Bem Fechado.
 * O tema escuro do painel/login é aplicado só nas telas com .tema-app.
 */
import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { planos } from "@/lib/landing/planos";
import { DESCRICAO_SITE, NOME, SLOGAN, URL_SITE } from "@/lib/site/marca";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const title = `${NOME} | Orçamento, Pix e lembrete no WhatsApp`;

export const metadata: Metadata = {
  metadataBase: new URL(URL_SITE),
  title: { default: title, template: `%s | ${NOME}` },
  description: DESCRICAO_SITE,
  applicationName: NOME,
  authors: [{ name: NOME }],
  keywords: [
    "orçamento pelo WhatsApp",
    "orçamento de pintura",
    "orçamento de ar-condicionado",
    "orçamento de eletricista",
    "Pix copia e cola",
    "lembrete de cliente",
    "prestador de serviço",
    "loja",
    NOME,
  ],
  openGraph: {
    title: `${NOME}: ${SLOGAN}`,
    description: DESCRICAO_SITE,
    locale: "pt_BR",
    type: "website",
    siteName: NOME,
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: `${NOME}: ${SLOGAN}`,
    description: DESCRICAO_SITE,
  },
  robots: { index: true, follow: true },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: NOME,
    statusBarStyle: "black",
  },
  formatDetection: { telephone: false },
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  themeColor: "#0E5A43",
  width: "device-width",
  initialScale: 1,
};

/** Aplica o tema salvo antes da primeira pintura (evita o "flash" claro/escuro). */
const scriptTema = `(function(){try{var t=localStorage.getItem('fz-tema');var d=t==='escuro'||(t!=='claro'&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark')}catch(e){}})();`;

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: NOME,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  inLanguage: "pt-BR",
  description: DESCRICAO_SITE,
  url: URL_SITE,
  offers: [
    { "@type": "Offer", name: "Grátis", price: "0.00", priceCurrency: "BRL" },
    ...planos.map((plano) => ({
      "@type": "Offer",
      name: plano.name,
      price: plano.price.toFixed(2),
      priceCurrency: "BRL",
      description: plano.limitLabel,
    })),
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={`${jakarta.variable} ${inter.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: scriptTema }} />
      </head>
      <body className="min-h-full bg-paper font-sans text-foreground">
        {children}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </body>
    </html>
  );
}
