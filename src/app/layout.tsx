import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PaperCut | Healthcare document review",
  description: "Turn healthcare forms into reviewed, interoperable structured data.",
  icons: { icon: "/papercut-logo.png", apple: "/papercut-logo.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
