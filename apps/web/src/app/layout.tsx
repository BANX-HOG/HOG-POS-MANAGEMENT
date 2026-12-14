import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HOG POS",
  description: "Punto de venta, inventario y caja para tu negocio",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
