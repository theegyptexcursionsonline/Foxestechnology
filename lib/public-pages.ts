/**
 * Which pages a visitor can open, before and after the launch switch
 * (NEXT_PUBLIC_SHOW_COMING_SOON). The opening screen (`components/ConditionalLayout.tsx`)
 * and the page list search engines read (`app/sitemap.ts`) both take it from here, so the
 * list can never offer a page that shows "Opening soon".
 */

/**
 * /request-access is the CRM-front gateway: it must stay reachable while the
 * rest of the site is in coming-soon mode, so invited/approved prospects can
 * request access to the Foxes solutions.
 */
const OPEN_BEFORE_LAUNCH: readonly string[] = ['/request-access'];

/** Operator and solution landing pages are public before the launch too. */
const OPEN_BEFORE_LAUNCH_PREFIXES: readonly string[] = ['/operators/', '/ar/operators/', '/solutions/', '/ar/solutions/'];

export function isOpenBeforeLaunch(pathname: string): boolean {
  return OPEN_BEFORE_LAUNCH.includes(pathname) || OPEN_BEFORE_LAUNCH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export interface ListedPage {
  path: string;
  /** The same page in Arabic, at /ar + path. */
  arabic?: boolean;
}

/** Every page meant to be found. Search, the showcase and the job form are left out on purpose. */
export const LISTED_PAGES: readonly ListedPage[] = [
  { path: '/' },
  { path: '/operators/boat-operators', arabic: true },
  { path: '/operators/dinner-cruises', arabic: true },
  { path: '/operators/diving-centres', arabic: true },
  { path: '/operators/tour-agencies', arabic: true },
  { path: '/operators/water-sports', arabic: true },
  { path: '/solutions/ai-voice', arabic: true },
  { path: '/solutions/ai-search', arabic: true },
  { path: '/solutions/online-booking' },
  { path: '/solutions/ai' },
  { path: '/solutions/analytics' },
  { path: '/solutions/kiosk' },
  { path: '/solutions/pos-hardware' },
  { path: '/request-access' },
  { path: '/solutions' },
  { path: '/pricing', arabic: true },
  { path: '/features' },
  { path: '/about' },
  { path: '/contact' },
  { path: '/support' },
  { path: '/careers' },
  { path: '/privacy-policy' },
  { path: '/terms-of-service' },
  { path: '/cookie-policy' },
  { path: '/refund-policy' },
];

/** The home address stays listed before the launch: it answers with the opening screen, which is meant to be seen. */
export function listedPages(comingSoon: boolean): readonly ListedPage[] {
  return comingSoon ? LISTED_PAGES.filter(({ path }) => path === '/' || isOpenBeforeLaunch(path)) : LISTED_PAGES;
}
