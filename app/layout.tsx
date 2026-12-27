// app/layout.tsx
import { Inter, Poppins, Tajawal, Manrope, IBM_Plex_Sans_Arabic } from 'next/font/google';
import ConditionalLayout from '@/components/ConditionalLayout';
import { EARLY_TAPS_SCRIPT } from '@/lib/earlyTaps';
import './globals.css';
import type { Metadata } from 'next';

// Meta Title, Description, and Social Sharing tags added
// Absolute base for every relative metadata URL (preview images, canonicals).
// Without it Next falls back to http://localhost:3000 in production, so WhatsApp
// and social previews of every page pointed at an address nobody can reach.
const SITE_URL = 'https://foxestechnology.com';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Foxes Technology | Booking tools for tour and activity operators',
    template: '%s | Foxes Technology',
  },
  description: 'Foxes Technology builds booking, voice and search tools for tour and activity operators in Egypt, the GCC and MENA. Access is opening in stages: join the priority list or request access.',
  openGraph: {
    title: 'Foxes Technology | Booking tools for tour and activity operators',
    description: 'Booking, voice and search tools for tour and activity operators in Egypt, the GCC and MENA. Access is opening in stages.',
    url: 'https://foxestechnology.com',
    siteName: 'Foxes Technology',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Foxes Technology | Booking tools for tour and activity operators',
    description: 'Booking, voice and search tools for tour and activity operators in Egypt, the GCC and MENA. Access is opening in stages.',
    images: ['/og-image.png'],
  },
};

// Fonts (29 Nov 2026): every page used to preload 21 font files, Arabic ones on
// English pages too. Inter and Manrope are variable fonts, so one file each covers
// every weight and only those two are preloaded. Poppins and the Arabic fonts load
// when a page uses them (their @font-face rules stay), never ahead of time.
const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const poppins = Poppins({
  subsets: ['latin'],
  variable: '--font-poppins',
  display: 'swap',
  weight: ['400', '500', '600', '700', '800', '900'],
  preload: false,
});

const tajawal = Tajawal({
  subsets: ['arabic'],
  variable: '--font-tajawal',
  display: 'swap',
  weight: ['300', '400', '500', '700', '800', '900'],
  preload: false,
});

const manrope = Manrope({
  subsets: ['latin'],
  variable: '--font-manrope',
  display: 'swap',
});

const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic'],
  variable: '--font-plex-arabic',
  display: 'swap',
  weight: ['300', '400', '500', '600', '700'],
  preload: false,
});

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${poppins.variable} ${tajawal.variable} ${manrope.variable} ${plexArabic.variable} font-inter bg-white text-slate-800 antialiased`}>
        {/* Remembers a menu tapped before the page's code arrives (#3300). */}
        <script dangerouslySetInnerHTML={{ __html: EARLY_TAPS_SCRIPT }} />
        <ConditionalLayout>{children}</ConditionalLayout>
      </body>
    </html>
  );
}
