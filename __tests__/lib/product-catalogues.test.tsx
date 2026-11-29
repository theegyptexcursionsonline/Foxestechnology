/**
 * One price source (owner, 29 Nov 2026): plan figures on the pricing page come only
 * from a product's own published plan list, and only for products the portal lists
 * as "published plans". Anything doubtful is dropped whole; nothing is invented.
 */
import { render, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProductsAndPlans from '@/components/pricing/ProductsAndPlans';
import { CATALOGUE_SOURCES, formatAmount, loadPublishedCatalogues, parseCatalogue } from '@/lib/product-catalogues';
import { pricingModeFor } from '@/lib/product-plans';

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt, src }: { alt: string; src: string }) => <img alt={alt} src={src} />,
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

// The shape AI Booking publishes today (figures here are test data, not prices).
const PUBLISHED = {
  success: true,
  data: {
    plans: [
      { id: 'starter', name: 'Starter', limits: { users: 2 }, prices: { month: { amount: 11, currency: 'USD' }, year: { amount: 110, currency: 'USD' } } },
      { id: 'pro', name: 'Professional', prices: { month: { amount: 22, currency: 'USD' } } },
    ],
  },
};

describe('reading a published plan list', () => {
  it('keeps id, name and each published amount, and nothing else', () => {
    expect(parseCatalogue(PUBLISHED)).toEqual([
      { id: 'starter', name: 'Starter', month: { amount: 11, currency: 'USD' }, year: { amount: 110, currency: 'USD' } },
      { id: 'pro', name: 'Professional', month: { amount: 22, currency: 'USD' } },
    ]);
    expect(parseCatalogue({ plans: PUBLISHED.data.plans })).toHaveLength(2);
  });

  it.each([
    ['no plans', { plans: [] }],
    ['not a list', { plans: 'starter' }],
    ['a zero price', { plans: [{ id: 'a', name: 'A', prices: { month: { amount: 0, currency: 'USD' } } }] }],
    ['a negative price', { plans: [{ id: 'a', name: 'A', prices: { month: { amount: -5, currency: 'USD' } } }] }],
    ['a price as text', { plans: [{ id: 'a', name: 'A', prices: { month: { amount: '49', currency: 'USD' } } }] }],
    ['an odd currency', { plans: [{ id: 'a', name: 'A', prices: { month: { amount: 5, currency: 'dollars' } } }] }],
    ['a missing name', { plans: [{ id: 'a', prices: {} }] }],
    ['an id with markup', { plans: [{ id: '<b>', name: 'A', prices: {} }] }],
    ['too many plans', { plans: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `P${i}`, prices: {} })) }],
  ])('drops the whole list on %s', (_, body) => {
    expect(parseCatalogue(body)).toBeNull();
  });

  it('reads only the lists of products the portal lists as published plans (AI Voice today)', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue({ ok: true, json: async () => PUBLISHED });
    const catalogues = await loadPublishedCatalogues();
    const read = fetchMock.mock.calls.map(([url]) => String(url));
    for (const [key, url] of Object.entries(CATALOGUE_SOURCES)) {
      const published = pricingModeFor(key as never) === 'own-page';
      expect(read.includes(url!), key).toBe(published);
      expect(key in catalogues, key).toBe(published);
    }
    expect(read).not.toContain(CATALOGUE_SOURCES.booking);
    expect(read).not.toContain(CATALOGUE_SOURCES.search);
  });
});

describe('amounts in each language', () => {
  it('English uses the currency sign; Arabic names the currency in words, so no sign can flip in right-to-left text', () => {
    expect(formatAmount({ amount: 99, currency: 'USD' }, 'en')).toBe('$99');
    const ar = formatAmount({ amount: 99, currency: 'USD' }, 'ar');
    expect(ar).toContain('دولار أمريكي');
    expect(ar).not.toMatch(/US\$|\$/);
    expect(formatAmount({ amount: 4790, currency: 'USD' }, 'ar')).toMatch(/^٤٬٧٩٠ دولار أمريكي$/);
  });
});

describe('the pricing card', () => {
  const plans = parseCatalogue(PUBLISHED)!;

  it('shows the figures of a published-plans product exactly as its list gives them, in both languages', () => {
    for (const locale of ['en', 'ar'] as const) {
      const { container, unmount } = render(<ProductsAndPlans locale={locale} catalogues={{ voice: plans }} />);
      const card = container.querySelector<HTMLElement>('[data-product="voice"]')!;
      const list = within(card).getByTestId('catalogue-voice');
      expect(list.textContent).toContain('Starter');
      expect(list.textContent).toContain(formatAmount({ amount: 11, currency: 'USD' }, locale));
      expect(list.textContent).toContain(formatAmount({ amount: 110, currency: 'USD' }, locale));
      expect(list.textContent).toContain(locale === 'en' ? 'From the product’s own plan list' : 'من قائمة باقات المنتج نفسه');
      unmount();
    }
  });

  it('shows a one-time price as one-time, and a plan with no figure as agreed, never a made-up amount', () => {
    const list = parseCatalogue({ plans: [
      { id: 'operator', name: 'Operator', prices: { once: { amount: 33, currency: 'USD' } } },
      { id: 'enterprise', name: 'Enterprise', prices: {} },
    ] })!;
    const { container } = render(<ProductsAndPlans locale="en" catalogues={{ voice: list }} />);
    const card = within(container.querySelector<HTMLElement>('[data-product="voice"]')!).getByTestId('catalogue-voice');
    expect(card.textContent).toContain(`${formatAmount({ amount: 33, currency: 'USD' }, 'en')} one-time`);
    expect(card.textContent).toContain('Enterprise');
    expect(card.textContent).toContain('Agreed with you');
  });

  it('a list that fails to load leaves the card as it was', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await loadPublishedCatalogues()).toEqual({});
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }));
    expect(await loadPublishedCatalogues()).toEqual({});
  });

  it('shows no figure on a by-request product even when a list is handed in', () => {
    const { container } = render(<ProductsAndPlans locale="en" catalogues={{ booking: plans }} />);
    const card = container.querySelector<HTMLElement>('[data-product="booking"]')!;
    expect(within(card).queryByTestId('catalogue-booking')).toBeNull();
    expect(card.textContent).not.toContain(formatAmount({ amount: 11, currency: 'USD' }, 'en'));
  });

  it('shows no figure anywhere when no list could be read', () => {
    const { container } = render(<ProductsAndPlans locale="en" catalogues={{}} />);
    expect(container.querySelector('[data-testid^="catalogue-"]')).toBeNull();
  });
});
