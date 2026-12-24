import type { Metadata, Viewport } from "next";
import "./globals.css";
import UpdateAvailableBanner from "@/components/UpdateAvailableBanner";

export const metadata: Metadata = {
  title: "Shinwari Hotel Rawalpindi | Live Charcoal Karahi & BBQ",
  description:
    "Order authentic Peshawari Shinwari Karahi, Dumba, and Charcoal BBQ online in Rawalpindi with our On-Time Delivery Guarantee.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: "#F8F9FB",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <style>{`:root{--font-display:'Playfair Display',Georgia,serif;--font-sans:'Plus Jakarta Sans',system-ui,sans-serif;}`}</style>
      </head>
      <body className="font-sans antialiased bg-[#F8F9FB] text-zinc-900 selection:bg-zinc-900 selection:text-white">
        {children}
        <UpdateAvailableBanner />
      </body>
    </html>
  );
}
