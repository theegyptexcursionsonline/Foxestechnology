import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { isOpenBeforeLaunch, LISTED_PAGES } from '@/lib/public-pages';

type Redirect = { source: string; destination: string; permanent: boolean };

// next.config.ts is written as a CommonJS module, so it is read the way Next reads it.
async function redirects(): Promise<Redirect[]> {
  const module = { exports: {} as { redirects: () => Promise<Redirect[]> } };
  new Function('module', 'require', readFileSync(join(process.cwd(), 'next.config.ts'), 'utf8'))(module, createRequire(import.meta.url));
  return module.exports.redirects();
}

const root = join(process.cwd(), 'app/ar');
const arabicPages = readdirSync(root, { recursive: true, encoding: 'utf8' })
  .filter((file) => /(^|\/)page\.tsx$/.test(file))
  .map((file) => file.replace(/\/?page\.tsx$/, ''))
  .sort();

/** Next's own matcher, the one the site is served with. */
async function answer(path: string): Promise<string | null> {
  const { pathToRegexp, compile } = createRequire(import.meta.url)('next/dist/compiled/path-to-regexp') as {
    pathToRegexp: (source: string, keys: Array<{ name: string }>, options: object) => RegExp;
    compile: (destination: string, options: object) => (params: object) => string;
  };
  for (const { source, destination } of await redirects()) {
    const keys: Array<{ name: string }> = [];
    const found = pathToRegexp(source, keys, { strict: true, sensitive: false, delimiter: '/' }).exec(path);
    if (!found) continue;
    const [address, query] = destination.split('?');
    const params = Object.fromEntries(keys.map(({ name }, i) => [name, address.includes(`:${name}*`) ? (found[i + 1] ?? '').split('/').filter(Boolean) : found[i + 1]]));
    return (compile(address, { validate: false })(params) || '/') + (query ? `?${query}` : '');
  }
  return null;
}

describe('an address that starts with a language', () => {
  it('leaves every page that exists in Arabic alone', async () => {
    expect(arabicPages).toHaveLength(8);
    for (const page of arabicPages) expect([page, await answer(`/ar/${page}`)]).toEqual([page, null]);
    // The page list search engines read names the same ones.
    expect(LISTED_PAGES.filter(({ arabic }) => arabic).map(({ path }) => path.slice(1)).sort()).toEqual(arabicPages);
  });

  it('leads to the English page where there is no Arabic one', async () => {
    for (const [asked, reached] of [
      ['/en', '/'], ['/en/pricing', '/pricing'], ['/en/solutions/ai-voice', '/solutions/ai-voice'],
      ['/ar/about', '/about'], ['/ar/contact', '/contact'], ['/ar/solutions', '/solutions'], ['/ar/solutions/kiosk', '/solutions/kiosk'],
      ['/ar/pricing-old', '/pricing-old'], ['/ar/request-access', '/request-access?lang=ar'],
    ]) expect([asked, await answer(asked)]).toEqual([asked, reached]);
  });

  it('opens an Arabic page for /ar, one that is not behind the opening screen', async () => {
    const reached = (await answer('/ar'))!;
    expect(existsSync(join(process.cwd(), 'app', reached, 'page.tsx'))).toBe(true);
    expect(reached.startsWith('/ar/')).toBe(true);
    expect(isOpenBeforeLaunch(reached)).toBe(true);
  });

  it('touches nothing else, and is never remembered for good', async () => {
    for (const path of ['/', '/about', '/arabic', '/enterprise', '/careers/apply', '/api/contact']) expect([path, await answer(path)]).toEqual([path, null]);
    expect((await redirects()).every(({ permanent }) => permanent === false)).toBe(true);
  });
});
