/**
 * The products-and-plans page (/pricing and /ar/pricing), rebuilt 28 Nov 2026.
 *
 * Before: a Starter / Professional / Enterprise table ($99 / $199 / Custom, a 14-day free
 * trial, "99.9% uptime guaranteed SLA", "24/7 monitoring", a 4.9/5 rating) that matched no
 * Foxes product and no contract. It sat behind the coming-soon screen and would have shown to
 * every visitor the day that screen is lifted.
 *
 * Now: one card per product, each saying exactly what the client portal says for it
 * (foxes-support-portal `PRODUCT_PRICING_SOURCES`, copied in lib/product-plans.ts), with no
 * figure and no service promise. These tests fail if a currency figure or one of those
 * promises comes back, or if any product's mode drifts from the portal's list.
 */
import fs from 'node:fs';
import path from 'node:path';
import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PricingPage, { metadata as enMetadata } from '@/app/pricing/page';
import ArabicPricingPage, { metadata as arMetadata } from '@/app/ar/pricing/page';
import {
  PORTAL_PRICING_SOURCES,
  PRODUCT_CARDS,
  pricingActionFor,
  pricingModeFor,
  type ProductKey,
} from '@/lib/product-plans';
import { SOLUTIONS as REQUEST_ACCESS_SOLUTIONS } from '@/app/request-access/solutions';
import { searchableContent } from '@/lib/searchData';

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt, src }: { alt: string; src: string }) => <img alt={alt} src={src} />,
}));

const pathname = { current: '/pricing' };
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }));
vi.mock('@/app/ComingSoonContent', () => ({ default: () => <div data-testid="coming-soon">Coming soon</div> }));
vi.mock('@/components/Header', () => ({ default: () => <header data-testid="site-header" /> }));
vi.mock('@/components/Footer', () => ({ default: () => <footer data-testid="site-footer" /> }));

// The pages read each product's published plan list over the network; these tests
// never touch it. Figures from a list are covered in __tests__/lib/product-catalogues.test.tsx.
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('no network in tests')));
});

const ROOT = path.resolve(__dirname, '../..');

/** Every source file the page is built from. A figure typed into any of them fails the test. */
const PAGE_SOURCES = [
  'app/pricing/page.tsx',
  'app/ar/pricing/page.tsx',
  'components/pricing/ProductsAndPlans.tsx',
  'lib/product-plans.ts',
  'lib/product-catalogues.ts',
];

/** A figure with a currency: $99, 99 USD, US$ 1,430, EGP 500, 199/month, or an Arabic currency word. (`${` is a template literal, not a price.) */
const CURRENCY_FIGURE =
  /[$€£¥]\s?\d|\d[\d,.]*\s?[$€£¥](?!\{)|\b(?:USD|EUR|GBP|EGP|SAR|AED|QAR|KWD)\s?\d|\d[\d,.]*\s?(?:USD|EUR|GBP|EGP|SAR|AED|QAR|KWD)\b|\d+\s?(?:\/|per\s)(?:mo|month|yr|year)\b|جنيه|دولار|ريال|درهم|يورو/i;

/** Promises no contract backs: service levels, uptime, round-the-clock cover, ratings, trials. */
const UNBACKED_PROMISE =
  /\bSLA\b|uptime|\d+(?:\.\d+)?\s?%|24\s?\/\s?7|guarantee|PCI|free trial|cancel anytime|no credit card|most popular|\b\d(?:\.\d)?\s?\/\s?5\b|reviews|ضمان|على مدار الساعة|تجربة مجانية/i;

function readSource(file: string) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8');
}

/** The portal's PRODUCT_PRICING_SOURCES, read from a portal checkout beside this one, if any. */
function portalSourcesOnDisk(): Record<string, { url: string; byRequest: boolean }> | null {
  const candidates = [
    path.resolve(ROOT, '../foxes-support-portal/src/lib/solutions.ts'),
    path.resolve(ROOT, '../../foxes-support-portal/src/lib/solutions.ts'),
  ];
  const file = candidates.find((candidate) => fs.existsSync(candidate));
  if (!file) return null;
  const source = fs.readFileSync(file, 'utf8');
  const block = source.match(/PRODUCT_PRICING_SOURCES[^=]*=\s*Object\.freeze\(\{([\s\S]*?)\n\}\);/);
  if (!block) throw new Error(`PRODUCT_PRICING_SOURCES not found in ${file}`);
  const entries: Record<string, { url: string; byRequest: boolean }> = {};
  const entry = /^\s*(\w+):\s*Object\.freeze\(\{\s*url:\s*"([^"]+)"(\s*,\s*byRequest:\s*true)?\s*\}\)/gm;
  for (const m of block[1].matchAll(entry)) entries[m[1]] = { url: m[2], byRequest: Boolean(m[3]) };
  return entries;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  pathname.current = '/pricing';
});

describe('the detectors catch what the old page said', () => {
  it.each(['$99', '$1,908', '99 USD', 'EGP 500', '199/month', '159 per month', '٣٩ دولار'])('figure: %s', (text) => {
    expect(text).toMatch(CURRENCY_FIGURE);
  });
  it.each(['99.9% Uptime', 'Guaranteed SLA', '24/7 system monitoring', '14-day free trial', '4.9/5 Rating', '500+ Reviews', 'PCI DSS Compliant'])(
    'promise: %s',
    (text) => {
      expect(text).toMatch(UNBACKED_PROMISE);
    },
  );
});

describe('mode per product matches the client portal', () => {
  it('the copy covers exactly the products the page shows, in the portal order', () => {
    expect(PRODUCT_CARDS.map((c) => c.key)).toEqual(['booking', 'voice', 'search', 'attractions', 'airport', 'support']);
    expect(new Set(PRODUCT_CARDS.map((c) => c.key))).toEqual(new Set(Object.keys(PORTAL_PRICING_SOURCES)));
  });

  it('the copy pins today’s portal answer: AI Voice links its own price list, every other product is by request', () => {
    const modes = Object.fromEntries((Object.keys(PORTAL_PRICING_SOURCES) as ProductKey[]).map((k) => [k, pricingModeFor(k)]));
    expect(modes).toEqual({
      booking: 'by-request',
      voice: 'own-page',
      search: 'by-request',
      attractions: 'by-request',
      support: 'by-request',
      airport: 'by-request',
    });
  });

  const portal = portalSourcesOnDisk();
  it.runIf(portal !== null)('the copy equals the portal checkout next to this repository', () => {
    const copy = Object.fromEntries(
      Object.entries(PORTAL_PRICING_SOURCES).map(([k, v]) => [k, { url: v.url, byRequest: Boolean(v.byRequest) }]),
    );
    expect(copy).toEqual(portal);
  });

  it('every by-request product can be asked for on /request-access', () => {
    for (const card of PRODUCT_CARDS) {
      if (pricingModeFor(card.key) !== 'by-request') continue;
      expect(Object.keys(REQUEST_ACCESS_SOLUTIONS)).toContain(card.key);
    }
  });
});

for (const locale of ['en', 'ar'] as const) {
  describe(`${locale === 'en' ? '/pricing' : '/ar/pricing'} renders one truthful card per product`, () => {
    const renderPage = async () => render(locale === 'en' ? await PricingPage() : await ArabicPricingPage());

    it('one card per product, each with the portal’s mode and the matching action', async () => {
      const { container } = await renderPage();
      const cards = Array.from(container.querySelectorAll<HTMLElement>('[data-product]'));
      expect(cards.map((c) => c.dataset.product)).toEqual(PRODUCT_CARDS.map((c) => c.key));

      for (const card of cards) {
        const key = card.dataset.product as ProductKey;
        const source = PORTAL_PRICING_SOURCES[key];
        expect(card.dataset.pricingMode, key).toBe(source.byRequest ? 'by-request' : 'own-page');

        const action = pricingActionFor(key, locale);
        const link = within(card).getByRole('link', { name: new RegExp(action.label) });
        if (source.byRequest) {
          expect(link.getAttribute('href')).toBe(`/request-access?solution=${key}&source=foxestechnology`);
          expect(link.getAttribute('target')).toBeNull();
        } else {
          const href = new URL(link.getAttribute('href') ?? '');
          expect(`${href.origin}${href.pathname}`).toBe(source.url);
          expect(href.searchParams.get('lang')).toBe(locale);
          expect(link.getAttribute('target')).toBe('_blank');
          expect(link.getAttribute('rel')).toContain('noopener');
        }
        expect(within(card).getByText(action.status)).toBeInTheDocument();
      }
    });

    it('carries no currency figure and no unbacked promise', async () => {
      const { container } = await renderPage();
      const text = container.textContent ?? '';
      expect(text).not.toMatch(CURRENCY_FIGURE);
      expect(text).not.toMatch(UNBACKED_PROMISE);
    });

    it('links to the other language', async () => {
      await renderPage();
      const other = screen.getByRole('link', { name: locale === 'en' ? 'العربية' : 'English' });
      expect(other.getAttribute('href')).toBe(locale === 'en' ? '/ar/pricing' : '/pricing');
    });
  });
}

describe('page sources', () => {
  it.each(PAGE_SOURCES)('%s has no hard-coded currency figure and no unbacked promise', (file) => {
    readSource(file)
      .split('\n')
      .forEach((line, i) => {
        // Comments may name what was removed; only the shipped copy is checked line by line.
        if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
        expect(line, `${file}:${i + 1}`).not.toMatch(CURRENCY_FIGURE);
        expect(line, `${file}:${i + 1}`).not.toMatch(UNBACKED_PROMISE);
      });
  });

  it('both pages have their own title, canonical address and language alternates', () => {
    expect(enMetadata.title).toBe('Products and plans');
    expect(arMetadata.title).toBe('المنتجات والباقات');
    for (const m of [enMetadata, arMetadata]) {
      expect(m.alternates?.languages).toMatchObject({
        en: 'https://foxestechnology.com/pricing',
        ar: 'https://foxestechnology.com/ar/pricing',
      });
    }
  });
});

describe('the coming-soon screen still covers the page', () => {
  it.each(['/pricing', '/ar/pricing'])('%s shows the coming-soon screen while the switch is on', async (route) => {
    vi.stubEnv('NEXT_PUBLIC_SHOW_COMING_SOON', 'true');
    pathname.current = route;
    const { default: ConditionalLayout } = await import('@/components/ConditionalLayout');
    render(
      <ConditionalLayout>
        {await PricingPage()}
      </ConditionalLayout>,
    );
    expect(screen.getByTestId('coming-soon')).toBeInTheDocument();
    expect(screen.queryByTestId('products-and-plans')).toBeNull();
  });

  it('with the switch off, /pricing sits in the site header and footer and /ar/pricing brings its own', async () => {
    vi.stubEnv('NEXT_PUBLIC_SHOW_COMING_SOON', 'false');
    const { default: ConditionalLayout } = await import('@/components/ConditionalLayout');

    pathname.current = '/pricing';
    const en = render(
      <ConditionalLayout>
        {await PricingPage()}
      </ConditionalLayout>,
    );
    expect(en.getByTestId('site-header')).toBeInTheDocument();
    expect(en.getByTestId('products-and-plans')).toBeInTheDocument();
    en.unmount();

    pathname.current = '/ar/pricing';
    const ar = render(
      <ConditionalLayout>
        {await ArabicPricingPage()}
      </ConditionalLayout>,
    );
    expect(ar.queryByTestId('site-header')).toBeNull();
    expect(ar.getByTestId('products-and-plans')).toBeInTheDocument();
  });
});

/**
 * 28 Nov 2026: the site search records (lib/searchData.ts, what the search box and the hosted index
 * are built from) promised "24/7" support, "99.98% system uptime", service level agreements,
 * PCI-DSS and GDPR compliance, a 30-day free trial on every operator page, offices in Dubai and
 * Riyadh, and commissions "cut in half". None is backed by a contract. The same detector as the
 * pricing page, plus the claims only these records made.
 */
describe('site search records', () => {
  /** Claims the records made that the pricing detector does not cover. */
  const RECORD_ONLY_CLAIM =
    /service levels?|round[- ]the[- ]clock|around the clock|compliant|\bGDPR\b|\bISO\s?\d|\bSOC\s?2\b|certified|free for \d+ days|money-back|\d+\+|in half|hundreds|zapier|offices in|Dubai|Riyadh|\bstars?\b|\brated\b|مجاني|النصف|\d+\+/i;
  /** The pricing detector, less the bare word "reviews": collecting reviews is a feature record. */
  const RECORD_PROMISE = new RegExp(UNBACKED_PROMISE.source.replace('|reviews', ''), 'i');
  /** The refund record repeats the published refund policy (legal text, unchanged here). */
  const REFUND_POLICY = 'app/refund-policy/page.tsx';

  const text = (record: (typeof searchableContent)[number]) =>
    [record.title, record.description, record.content, ...(record.tags ?? [])].join(' \n ');

  it('the detectors catch what the records said before', () => {
    for (const old of [
      '24/7 live chat, email support, phone support',
      '99.98% system uptime.',
      'PCI-DSS compliant with fraud protection',
    ]) expect(old).toMatch(RECORD_PROMISE);
    expect('4.9/5 Rating').toMatch(RECORD_PROMISE);
    for (const old of [
      'service level agreements',
      'GDPR compliant with industry-standard security',
      'Free for 30 days, no setup fee',
      'مجاني 30 يوم، بدون رسوم تركيب',
      'Manage 100+ products',
      'cut commissions in half',
      'وخفّض العمولات إلى النصف',
      'Offices in Cairo, Dubai, and Riyadh',
      'hundreds more through our API and Zapier integration',
    ]) expect(old).toMatch(RECORD_ONLY_CLAIM);
  });

  it('there are records, each with a unique id and a site address', () => {
    expect(searchableContent.length).toBeGreaterThan(40);
    const ids = searchableContent.map((r) => r.objectID);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of searchableContent) expect(r.url, r.objectID).toMatch(/^\//);
  });

  it.each(searchableContent.filter((r) => r.objectID !== 'refund-policy').map((r) => [r.objectID, r] as const))(
    '%s makes no unbacked promise',
    (_id, record) => {
      expect(text(record)).not.toMatch(RECORD_PROMISE);
      expect(text(record)).not.toMatch(RECORD_ONLY_CLAIM);
      expect(text(record)).not.toMatch(CURRENCY_FIGURE);
    },
  );

  it('the refund record says only what the published refund policy says', () => {
    const record = searchableContent.find((r) => r.objectID === 'refund-policy')!;
    const policy = readSource(REFUND_POLICY);
    expect(record.content).toContain('30-day money-back guarantee');
    expect(policy).toContain('30-day money-back guarantee');
    expect(text(record)).not.toMatch(/\bSLA\b|uptime|24\s?\/\s?7|PCI|GDPR|free trial/i);
  });

  it('the support records name no hours, figures or plan tiers', () => {
    for (const id of ['support-center', 'faq-support']) {
      const record = searchableContent.find((r) => r.objectID === id)!;
      expect(text(record), id).not.toMatch(/24\s?\/\s?7|uptime|%|Professional\+?|Enterprise|priority support/i);
    }
  });
});
