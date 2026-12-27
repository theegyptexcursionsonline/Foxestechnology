/**
 * /robots.txt and /sitemap.xml answered 404 on the live site (27 Dec 2026). The list of pages must
 * match the pages the site has, and never offer one the opening screen covers.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { LISTED_PAGES, isOpenBeforeLaunch } from '@/lib/public-pages';

const ROOT = path.resolve(__dirname, '../..');
const pageFile = (route: string) => path.join(ROOT, 'app', route, 'page.tsx');
const addresses = () => sitemap().map(({ url }) => new URL(url).pathname);

afterEach(() => vi.unstubAllEnvs());

describe('sitemap', () => {
  it('lists only pages that exist, and says so when a page has an Arabic version', () => {
    for (const { path: route, arabic } of LISTED_PAGES) {
      expect(fs.existsSync(pageFile(route)), route).toBe(true);
      expect(fs.existsSync(pageFile(`/ar${route}`)), `/ar${route}`).toBe(Boolean(arabic));
    }
  });

  it('misses no operator or solution page', () => {
    const listed = LISTED_PAGES.map((page) => page.path);
    for (const folder of ['operators', 'solutions']) {
      for (const name of fs.readdirSync(path.join(ROOT, 'app', folder), { withFileTypes: true })) {
        if (name.isDirectory()) expect(listed).toContain(`/${folder}/${name.name}`);
      }
    }
  });

  it('before the launch, offers no page the opening screen covers', () => {
    vi.stubEnv('NEXT_PUBLIC_SHOW_COMING_SOON', 'true');
    const open = addresses();
    expect(open).toContain('/');
    expect(open).toContain('/ar/operators/boat-operators');
    expect(open).toContain('/request-access');
    for (const route of open) expect(route === '/' || isOpenBeforeLaunch(route), route).toBe(true);
    for (const closed of ['/pricing', '/ar/pricing', '/solutions', '/contact']) expect(open).not.toContain(closed);
  });

  it('after the launch, offers them all, once each, with both languages linked', () => {
    vi.stubEnv('NEXT_PUBLIC_SHOW_COMING_SOON', 'false');
    const all = addresses();
    expect(all).toContain('/ar/pricing');
    expect(new Set(all).size).toBe(all.length);
    const arabic = sitemap().find(({ url }) => url.endsWith('/ar/pricing'))!;
    expect(arabic.alternates?.languages?.en).toBe('https://foxestechnology.com/pricing');
  });
});

describe('robots', () => {
  it('lets pages be read, keeps form endpoints out, and points to the list', () => {
    expect(robots()).toEqual({
      rules: { userAgent: '*', allow: '/', disallow: '/api/' },
      sitemap: 'https://foxestechnology.com/sitemap.xml',
    });
  });
});
