import type { Metadata, Viewport } from "next";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["600", "700", "800"],
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Shinwari Hotel Rawalpindi | Live Charcoal Karahi & BBQ",
  description:
    "Order authentic Peshawari Shinwari Karahi, Dumba, and Charcoal BBQ online in Rawalpindi with our On-Time Delivery Guarantee.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: "#090B0E",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${playfair.variable} ${jakarta.variable}`}>
      <body className="font-sans antialiased bg-obsidian text-zinc-100 selection:bg-ember selection:text-white">
        {children}
      </body>
    </html>
  );
}
