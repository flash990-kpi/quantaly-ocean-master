import type { Metadata, Viewport } from 'next';
import './globals.css';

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
    icon: [
      { url: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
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
    <html lang="it" className="dark" suppressHydrationWarning>
      <body
        className="bg-[#000000] text-[#FFFFFF] font-sans antialiased min-h-screen overflow-x-clip"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
