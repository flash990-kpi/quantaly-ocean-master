import type { Metadata, Viewport } from 'next';
import './globals.css';
import { GlobalAuroraCanvas } from '@/components/ui/AuroraBackdrop';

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

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('quantaly_theme_appearance_v1');if(t==='daylight'){document.documentElement.classList.remove('dark');document.documentElement.classList.add('daylight');document.documentElement.setAttribute('data-theme','daylight');}var a=localStorage.getItem('quantaly_aurora_prefs');if(a){var p=JSON.parse(a);if(p&&p.enabled!==false&&p.scope==='full-site'){document.documentElement.setAttribute('data-aurora-scope','full-site');}}}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="it" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        className="font-sans antialiased min-h-screen overflow-x-clip relative"
        suppressHydrationWarning
      >
        <GlobalAuroraCanvas />
        <div className="relative z-10 min-h-screen">{children}</div>
      </body>
    </html>
  );
}
