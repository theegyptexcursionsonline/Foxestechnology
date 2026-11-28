/**
 * Products and plans, as the public pricing page shows them.
 *
 * Foxes has one price list per product, and it is never this site. The client
 * portal (foxes-support-portal, `src/lib/solutions.ts`, `PRODUCT_PRICING_SOURCES`)
 * decides, product by product, whether a client asks for a plan ("by request") or
 * reads the product's own published pricing page. This page shows exactly the same
 * answer, so a visitor and a signed-in client are never told two different things.
 *
 * The two repositories cannot import each other, so the portal's list is copied
 * below and pinned to the portal revision it was read from. The test
 * `__tests__/content/products-and-plans.test.ts` fails when the page and this copy
 * disagree, when the copy and a portal checkout next to this one disagree, and when
 * any figure with a currency reaches the page. To change a product's mode, change
 * the portal first, then this copy and its revision, in the same release.
 *
 * Nothing here carries a price. Prices, plan names and service promises (uptime,
 * response times, support hours) are set by the owner per product and published
 * on that product's own site when it opens; until then the answer is "by request".
 */
import type { Locale } from '@/lib/i18n/operators';
import { REQUEST_ACCESS_LABEL } from '@/lib/contact';

/** The portal revision the copy below was read from (foxes-support-portal origin/main). */
export const PORTAL_PRICING_REVISION = '481d3c1';

export type PortalPricingSource = Readonly<{ url: string; byRequest?: boolean }>;

/** Copy of the portal's `PRODUCT_PRICING_SOURCES`, same keys and values, same order. */
export const PORTAL_PRICING_SOURCES: Readonly<Record<ProductKey, PortalPricingSource>> = Object.freeze({
  booking: Object.freeze({ url: 'https://booking.foxestechnology.com/pricing', byRequest: true }),
  voice: Object.freeze({ url: 'https://voice.foxestechnology.com/pricing' }),
  search: Object.freeze({ url: 'https://search.foxestechnology.com', byRequest: true }),
  attractions: Object.freeze({ url: 'https://foxestechnology.com', byRequest: true }),
  support: Object.freeze({ url: 'https://foxestechnology.com', byRequest: true }),
  airport: Object.freeze({ url: 'https://foxestechnology.com', byRequest: true }),
});

export type ProductKey = 'booking' | 'voice' | 'search' | 'attractions' | 'support' | 'airport';

/** How a visitor gets a plan for this product: ask us, or read the product's own price list. */
export type PricingMode = 'by-request' | 'own-page';

export function pricingModeFor(key: ProductKey): PricingMode {
  return PORTAL_PRICING_SOURCES[key].byRequest ? 'by-request' : 'own-page';
}

type Localized = Record<Locale, string>;

export type ProductCard = {
  key: ProductKey;
  name: string;
  blurb: Localized;
  /** This site's own page about the product, when it has one. */
  about?: Localized;
};

/** Order follows the portal's catalogue: the three core products first. */
export const PRODUCT_CARDS: readonly ProductCard[] = [
  {
    key: 'booking',
    name: 'AI Booking Engine',
    blurb: {
      en: 'A booking system for tour and activity operators, with a booking widget for your own website.',
      ar: 'نظام حجز لمشغّلي الرحلات والأنشطة، مع أداة حجز تضعها على موقعك.',
    },
    about: { en: '/solutions/online-booking', ar: '/solutions/online-booking' },
  },
  {
    key: 'voice',
    name: 'AI Voice Agent',
    blurb: {
      en: 'A voice concierge on your website that answers guests in Arabic or English and takes booking requests.',
      ar: 'مساعد صوتي على موقعك يجيب الضيوف بالعربية أو الإنجليزية ويستقبل طلبات الحجز.',
    },
    about: { en: '/solutions/ai-voice', ar: '/ar/solutions/ai-voice' },
  },
  {
    key: 'search',
    name: 'AI Search Agent',
    blurb: {
      en: 'A search and chat widget that answers visitors from your own tours.',
      ar: 'أداة بحث ومحادثة تجيب زوّار موقعك من رحلاتك أنت.',
    },
    about: { en: '/solutions/ai-search', ar: '/ar/solutions/ai-search' },
  },
  {
    key: 'attractions',
    name: 'Attraction Network',
    blurb: {
      en: 'Websites and online booking for attractions and their resellers.',
      ar: 'مواقع وحجز عبر الإنترنت للمعالم السياحية ووكلاء البيع.',
    },
  },
  {
    key: 'airport',
    name: 'Airport Platform',
    blurb: {
      en: 'Online booking for airport transfers.',
      ar: 'حجز توصيلات المطار عبر الإنترنت.',
    },
  },
  {
    key: 'support',
    name: 'FoxesConnect',
    blurb: {
      en: 'A shared inbox for your customer conversations, with an assistant that answers from your own knowledge and hands over to your team.',
      ar: 'صندوق وارد مشترك لمحادثات عملائك، مع مساعد يجيب من معلوماتك ويحوّل المحادثة إلى فريقك.',
    },
  },
];

export type PricingAction = {
  mode: PricingMode;
  /** Short label shown on the card where a price would usually sit. */
  status: string;
  /** One sentence on how the plan is agreed. */
  note: string;
  href: string;
  label: string;
  external: boolean;
};

const STATUS: Record<PricingMode, Localized> = {
  'by-request': { en: 'By request', ar: 'حسب الطلب' },
  'own-page': { en: 'Published plans', ar: 'باقات منشورة' },
};

const NOTE: Record<PricingMode, Localized> = {
  'by-request': {
    en: 'Tell us about your business and our team will agree a plan with you.',
    ar: 'أخبرنا عن نشاطك وسيتفق فريقنا معك على الباقة المناسبة.',
  },
  'own-page': {
    en: 'Plans and prices are published on the product’s own site.',
    ar: 'الباقات والأسعار منشورة على موقع المنتج نفسه.',
  },
};

const OWN_PAGE_LABEL: Localized = { en: 'See plans and pricing', ar: 'اطّلع على الباقات والأسعار' };

/** The one action a card offers, derived only from the portal's mode for that product. */
export function pricingActionFor(key: ProductKey, locale: Locale): PricingAction {
  const mode = pricingModeFor(key);
  if (mode === 'own-page') {
    const url = new URL(PORTAL_PRICING_SOURCES[key].url);
    url.searchParams.set('lang', locale);
    return {
      mode,
      status: STATUS[mode][locale],
      note: NOTE[mode][locale],
      href: url.toString(),
      label: OWN_PAGE_LABEL[locale],
      external: true,
    };
  }
  return {
    mode,
    status: STATUS[mode][locale],
    note: NOTE[mode][locale],
    // Same shape as lib/contact requestAccessHref; every key here is a /request-access solution.
    href: `/request-access?${new URLSearchParams({ solution: key, source: 'foxestechnology' }).toString()}`,
    label: REQUEST_ACCESS_LABEL[locale],
    external: false,
  };
}
