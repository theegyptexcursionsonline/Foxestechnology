/**
 * Plan figures on the pricing page come only from each product's own published
 * plan list (owner, 29 Nov 2026: one price source). This site never types a price.
 *
 * A product's figures show only when both are true:
 *  - the client portal lists the product as "published plans" (`pricingModeFor` is
 *    'own-page'); a "by request" product shows no figure even if its list exists,
 *    so opening a product's prices stays the portal's switch, not this site's;
 *  - the product publishes a public, read-only plan list at the address below.
 *
 * Every list is read on the server, checked field by field and dropped whole on
 * any doubt (timeout, error, odd shape, odd currency): the card then shows its
 * usual "see plans" link and nothing invented. Shape, shared by every product
 * (AI Booking's `GET /api/v1/public/plans` is the reference):
 *   { plans: [{ id, name, prices: { month?, year?, once?: { amount, currency } } }] }
 * A plan with no price is shown as agreed with the business, never with a made-up figure.
 * optionally wrapped as { success: true, data: { plans } }.
 */
import { pricingModeFor, type ProductKey } from '@/lib/product-plans';

/** Public plan lists. A product with no entry publishes none yet. */
export const CATALOGUE_SOURCES: Readonly<Partial<Record<ProductKey, string>>> = Object.freeze({
  booking: 'https://foxes-api-production.up.railway.app/api/v1/public/plans',
  voice: 'https://voice.foxestechnology.com/api/public/plans',
  search: 'https://search.foxestechnology.com/api/public/plans',
});

export type PlanPrice = { amount: number; currency: string };
/** A plan with no price at all is sold by agreement (the product published no figure). */
export type CataloguePlan = { id: string; name: string; month?: PlanPrice; year?: PlanPrice; once?: PlanPrice };
export type Catalogues = Partial<Record<ProductKey, CataloguePlan[]>>;

const MAX_PLANS = 6;
const READ_TIMEOUT_MS = 4000;
/** Re-read each list at most once an hour; a change on the product shows here within the hour. */
export const CATALOGUE_REVALIDATE_SECONDS = 3600;

function price(value: unknown): PlanPrice | undefined | null {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'object') return null;
  const { amount, currency } = value as { amount?: unknown; currency?: unknown };
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return null;
  if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) return null;
  return { amount, currency };
}

/** The list as published, or null when any part of it cannot be trusted. */
export function parseCatalogue(body: unknown): CataloguePlan[] | null {
  const root = body && typeof body === 'object' && 'data' in body ? (body as { data: unknown }).data : body;
  const plans = root && typeof root === 'object' ? (root as { plans?: unknown }).plans : undefined;
  if (!Array.isArray(plans) || plans.length === 0 || plans.length > MAX_PLANS) return null;
  const out: CataloguePlan[] = [];
  for (const raw of plans) {
    if (!raw || typeof raw !== 'object') return null;
    const { id, name, prices } = raw as { id?: unknown; name?: unknown; prices?: unknown };
    if (typeof id !== 'string' || !/^[a-z0-9_-]{1,40}$/i.test(id)) return null;
    if (typeof name !== 'string' || !name.trim() || name.length > 40) return null;
    const p = prices && typeof prices === 'object' ? (prices as { month?: unknown; year?: unknown; once?: unknown }) : {};
    const month = price(p.month);
    const year = price(p.year);
    const once = price(p.once);
    if (month === null || year === null || once === null) return null;
    out.push({ id, name: name.trim(), ...(month ? { month } : {}), ...(year ? { year } : {}), ...(once ? { once } : {}) });
  }
  return out;
}

async function read(url: string): Promise<CataloguePlan[] | null> {
  try {
    const res = await fetch(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
      next: { revalidate: CATALOGUE_REVALIDATE_SECONDS },
    } as RequestInit);
    if (!res.ok) return null;
    return parseCatalogue(await res.json());
  } catch {
    return null;
  }
}

/** Lists for the products whose portal mode is "published plans" and that publish one. */
export async function loadPublishedCatalogues(): Promise<Catalogues> {
  const keys = (Object.keys(CATALOGUE_SOURCES) as ProductKey[]).filter((key) => pricingModeFor(key) === 'own-page');
  const lists = await Promise.all(keys.map(async (key) => [key, await read(CATALOGUE_SOURCES[key]!)] as const));
  const out: Catalogues = {};
  for (const [key, plans] of lists) if (plans) out[key] = plans;
  return out;
}

/**
 * The amount in the page's language, whole units when the amount is whole.
 * Arabic names the currency in words ("٩٩ دولار أمريكي"): the "US$" symbol flips
 * inside right-to-left text and read "$US ٩٩" (29 Nov, same as EO's "$US 0.00").
 */
export function formatAmount(p: PlanPrice, locale: 'en' | 'ar'): string {
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
    style: 'currency',
    currency: p.currency,
    ...(locale === 'ar' ? { currencyDisplay: 'name' as const } : {}),
    maximumFractionDigits: Number.isInteger(p.amount) ? 0 : 2,
  }).format(p.amount);
}
