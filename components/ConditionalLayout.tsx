'use client';

import { usePathname } from 'next/navigation';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import ComingSoonContent from '@/app/ComingSoonContent';
import { PAGES_NEEDING_ROOM_FOR_THE_HEADER } from '@/lib/page-top';
import { isOpenBeforeLaunch } from '@/lib/public-pages';

export default function ConditionalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  // Check if coming soon mode is enabled
  const showComingSoon = process.env.NEXT_PUBLIC_SHOW_COMING_SOON === 'true';

  // If coming soon mode is enabled, show coming soon page for all routes except excluded ones
  if (showComingSoon && !isOpenBeforeLaunch(pathname)) {
    return <ComingSoonContent />;
  }

  // Pages that should NOT have header and footer (exact match)
  // /ar/pricing brings its own Arabic bar and footer.
  const noLayoutPages = ['/', '/coming-soon', '/api', '/showcase', '/request-access', '/ar/pricing'];

  // Path prefixes that bring their own header/footer (operator + solution landing pages)
  const noLayoutPrefixes = [
    '/operators/',
    '/ar/operators/',
    '/solutions/ai-voice',
    '/solutions/ai-search',
    '/ar/solutions/ai-voice',
    '/ar/solutions/ai-search',
  ];

  const shouldShowLayout =
    !noLayoutPages.includes(pathname) &&
    !noLayoutPrefixes.some((prefix) => pathname.startsWith(prefix));

  if (!shouldShowLayout) {
    return <>{children}</>;
  }

  // The header floats over the page. A page whose own markup starts at y=0 needs room for
  // it, or its first line sits under the logo (/careers/apply did, at 1440 and 390).
  const needsRoom = PAGES_NEEDING_ROOM_FOR_THE_HEADER.has(pathname);

  return (
    <>
      <Header />
      <main className={needsRoom ? 'pt-16 lg:pt-20' : undefined}>{children}</main>
      <Footer />
    </>
  );
}
