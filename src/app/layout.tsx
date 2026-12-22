import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Overlays } from '@/components/overlays';
import { BASE, CONFIG } from '@/lib/config';
import './globals.css';

export const metadata: Metadata = {
  title: CONFIG.orgName,
  manifest: `${BASE}/manifest.json`,
  icons: { icon: `${BASE}/icon.svg`, apple: `${BASE}/icon-192.png` },
  appleWebApp: { capable: true, title: 'Tuần tra' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#161b1c' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="vi"><body><div id="app">{children}</div><Overlays /></body></html>;
}
