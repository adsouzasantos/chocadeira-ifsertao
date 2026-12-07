import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

/* Fontes incorporadas ao projeto (licença SIL OFL), sem depender de serviço externo */
const nunito = localFont({
  src: "./fonts/nunito-latin.woff2",
  weight: "200 1000",
  variable: "--font-nunito",
  display: "swap",
});

const caveat = localFont({
  src: "./fonts/caveat-latin-700.woff2",
  weight: "700",
  variable: "--font-caveat",
  display: "swap",
});

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "ChocaBeca · Chocadeira Automatizada | Projeto de extensão IFSertãoPB",
    template: "%s · ChocaBeca",
  },
  description:
    "ChocaBeca: projeto de extensão do IFSertãoPB \"Chocadeira Automatizada: Tecnologia Social no Fortalecimento da Avicultura Familiar no Semiárido\". Monitoramento de temperatura, umidade e água da chocadeira em tempo real.",
  applicationName: "ChocaBeca",
  openGraph: {
    title: "ChocaBeca · Chocadeira Automatizada",
    description: "Projeto de extensão do IFSertãoPB: tecnologia social para a avicultura familiar no semiárido.",
    locale: "pt_BR",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#016B2F",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={`${nunito.variable} ${caveat.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
