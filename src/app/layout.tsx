import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { ServiceWorkerRegistrar } from "@/components/aytu/ServiceWorkerRegistrar";
import { ThemeProvider } from "@/components/theme-provider";

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin", "cyrillic", "cyrillic-ext", "latin-ext"],
  weight: ["400", "500", "600", "700", "800", "900"],
});

export const metadata: Metadata = {
  title: "AYTU+ — Айту: әр бала сөйлей алады",
  description:
    "AYTU+ (айту — «говорить») — первый трилингвальный ААС-коммуникатор для неговорящих детей: қазақша / по-русски / o'zbekcha. Локальные синтезированные голоса, пиктограммы ARASAAC, AR-карточки, общий профиль ребёнка.",
  keywords: [
    "AYTU",
    "Айту",
    "AAC",
    "ААС",
    "альтернативная коммуникация",
    "аутизм",
    "неговорящие дети",
    "казахский TTS",
    "Qoldau Hackathon",
    "Shymkent",
  ],
  authors: [{ name: "AYTU+ Team — Qoldau Hackathon 2026" }],
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
  openGraph: {
    title: "AYTU+ — первый казахскоязычный AAC-коммуникатор",
    description:
      "Три языка. Локальные голоса. AR-карточки. Для детей, которым есть что сказать.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0D9488",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="kk" suppressHydrationWarning>
      <body className={`${nunito.variable} font-sans antialiased bg-background text-foreground`}>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
          {children}
          <Toaster />
          <ServiceWorkerRegistrar />
        </ThemeProvider>
      </body>
    </html>
  );
}
