import type { Metadata } from "next";
import { Archivo, Courier_Prime } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { Providers } from "@/components/providers";
import { Header } from "@/components/header";
import { Attribution } from "@/components/ui";
import "./globals.css";

/** Archivo (variable width: condensed for display, normal for the interface) and Courier Prime for print. */
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });
const courier = Courier_Prime({ variable: "--font-courier", subsets: ["latin"], weight: ["400", "700"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  title: "Receipts: show the receipts for your Solana trades",
  description: "Any Solana wallet's real trading record from CoinGecko's on-chain data. Sign once to get yours stamped, minted on Solana and checkable by anyone.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${archivo.variable} ${courier.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Providers>
          <Header />
          <main className="mx-auto w-full max-w-6xl flex-1 px-5 pt-6 pb-20 sm:px-8">{children}</main>
          <footer className="border-t border-field-line">
            <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-6 text-sm text-field-soft sm:flex-row sm:items-center sm:justify-between sm:px-8">
              <Attribution />
              <p>Not financial advice. Records come from on-chain trades and can be incomplete.</p>
            </div>
          </footer>
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}
