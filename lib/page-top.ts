/**
 * Pages whose first screen is a white or near-white sheet rather than a dark hero.
 *
 * The site header (`components/Header.tsx`) floats over the page with no background of
 * its own until the visitor scrolls, and its type is white with a drop shadow, which
 * reads on a dark hero. On the pages listed here the top of the page is light, so that
 * same white type sat on white: on 24 December 2026 a walk measured the six menu links,
 * the search button and the phone menu button at a contrast ratio of 1.00–1.05 on
 * /privacy-policy, /terms-of-service, /cookie-policy, /refund-policy, /search and
 * /careers/apply — the whole navigation was invisible at 1440 and at 390.
 *
 * On these routes the header takes a light surface and dark type instead, and the page
 * body is pushed below the bar so nothing starts underneath it.
 *
 * Add a route here when its first section is light. `__tests__/guards/light-top-pages.test.ts`
 * checks every entry is a real page and that no page listed here opens on a dark hero.
 */
export const PAGES_WITH_A_LIGHT_TOP: ReadonlySet<string> = new Set([
  '/privacy-policy',
  '/terms-of-service',
  '/cookie-policy',
  '/refund-policy',
  '/search',
  '/careers/apply',
]);

/**
 * Routes whose own markup starts at the very top of the page, so the floating header
 * would cover their first line. `/careers/apply` opened with its "Back to Careers" link
 * underneath the logo at both 1440 and 390; the policy pages and `/search` already carry
 * their own top padding.
 */
export const PAGES_NEEDING_ROOM_FOR_THE_HEADER: ReadonlySet<string> = new Set([
  '/careers/apply',
]);
