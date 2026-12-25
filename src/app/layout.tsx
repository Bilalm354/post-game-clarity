import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { SiteAnalytics } from '@/components/SiteAnalytics';
import './globals.css';

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains-mono',
  subsets: ['latin'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'PostGameClarity — Football Telemetry & Workload Dashboard',
  description:
    'Zero-config post-match football telemetry, Banister TRIMP & ACWR workload tracking, GPS pitch canvas, and AI coach briefs from Garmin .fit and .csv exports.',
};

export const viewport: Viewport = {
  themeColor: '#090d14',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#06090f] text-white font-sans selection:bg-blue-600/35 selection:text-sky-100">
        {children}
        {/* The script is served by Vercel, so it would 404 anywhere else. */}
        {process.env.VERCEL ? <SiteAnalytics /> : null}
      </body>
    </html>
  );
}
