import type { Metadata, Viewport } from 'next';
import {
  Bricolage_Grotesque,
  Plus_Jakarta_Sans,
  Lexend,
  Atkinson_Hyperlegible,
} from 'next/font/google';
import './globals.css';

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const lexend = Lexend({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-lexend',
  display: 'swap',
});

const atkinson = Atkinson_Hyperlegible({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-atkinson',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Quantaly | Piattaforma EdTech Adattiva & Google Workspace',
  description:
    'Quantaly integra Google Classroom, Calendar, Tasks, Meet e Drive con chat crittografata E2EE, strumenti avanzati BES/DSA, Marketplace appunti e Quantaly Awards.',
  applicationName: 'Quantaly',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Quantaly',
  },
  icons: {
    icon: '/unnamed_edited (1).png',
    apple: '/unnamed_edited (1).png',
  },
  openGraph: {
    title: 'Quantaly | Piattaforma EdTech Adattiva',
    description:
      'Ecosistema scolastico integrato con Google Workspace, Aula Google Meet, Chat E2EE, accessibilità BES/DSA e Marketplace $QNT.',
    siteName: 'Quantaly',
    locale: 'it_IT',
    type: 'website',
  },
};

export const viewport: Viewport = {
  themeColor: '#000000',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="it"
      className={`dark ${bricolage.variable} ${jakarta.variable} ${lexend.variable} ${atkinson.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" href="/unnamed_edited (1).png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="theme-color" content="#000000" />
      </head>
      <body
        className="bg-[#000000] text-[#FFFFFF] font-sans antialiased min-h-screen overflow-x-clip"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
