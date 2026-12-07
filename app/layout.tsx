import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "eCommerce AI · Tu catálogo, listo para vender",
  description:
    "Productos, stock e imágenes con inteligencia artificial en un solo lugar.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
