import type { Metadata, Viewport } from "next";
import { Rajdhani } from "next/font/google";
import "./globals.css";

const fonteTitulo = Rajdhani({
  variable: "--fonte-titulo",
  subsets: ["latin"],
  weight: ["500", "700"],
});

export const metadata: Metadata = {
  title: "Sistema — Dieta",
  description: "Controle diário de kcal em formato de RPG: missões, nível e rank.",
  manifest: "manifest.webmanifest",
  appleWebApp: { capable: true, title: "Sistema", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#050a18",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${fonteTitulo.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
