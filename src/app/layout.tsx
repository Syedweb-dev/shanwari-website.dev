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
  themeColor: "#0a0a0b",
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
        <link rel="preconnect" href="https://res.cloudinary.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
        <link rel="preconnect" href="https://paupisuqegnbysxmuhgq.supabase.co" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://paupisuqegnbysxmuhgq.supabase.co" />
        <link rel="preload" as="image" href="/images/bg-charcoal-stage.jpg" />
        <link
          rel="preload"
          as="style"
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
          media="all"
        />
        <style>{`:root{--font-display:'Playfair Display',Georgia,serif;--font-sans:'Plus Jakarta Sans',system-ui,sans-serif;}html,body{background:#0a0a0b;}`}</style>
        <script
          dangerouslySetInnerHTML={{
            __html: `if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(function(r){r.update();}).catch(function(){});});}`,
          }}
        />
      </head>
      <body className="font-sans antialiased bg-[#0a0a0b] text-zinc-100 selection:bg-white selection:text-zinc-950">
        {children}
        <UpdateAvailableBanner />
      </body>
    </html>
  );
}
