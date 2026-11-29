import type { Locale } from "@/lib/i18n/operators";

// Every Foxes solution funnels its sign-up to /request-access?solution=<key>&source=<app>. The key
// picks the heading, the blurb and the interest that is ticked in advance; `signIn` is where an
// approved customer of that solution signs in.
//
// An approved business opens AI Booking, AI Search and FoxesConnect from the Foxes client portal
// (one sign-in, then each product opens already signed in). Their own sign-in pages sit behind a
// "coming soon" access code until each product opens to the public, so pointing an approved
// customer there was a dead end.
export const PORTAL_SIGN_IN = "https://support.foxestechnology.com/login";

interface Solution {
  label: string;
  blurb: string;
  /** The same line in Arabic, for /request-access?lang=ar. Product names stay in Latin script. */
  blurbAr: string;
  signIn?: string;
}

export const SOLUTIONS = {
  booking: {
    label: "AI Booking Engine",
    blurb: "A booking system for tour and activity operators, with a booking widget for your own website.",
    blurbAr: "نظام حجز لمنظمي الرحلات والأنشطة، مع أداة حجز تضعها على موقعك.",
    signIn: PORTAL_SIGN_IN,
  },
  voice: {
    label: "AI Voice Agent",
    blurb: "A voice concierge on your website that answers guests in Arabic or English and takes booking requests.",
    blurbAr: "مساعد صوتي على موقعك يجيب الزوار بالعربية أو الإنجليزية ويستقبل طلبات الحجز.",
    signIn: "https://voice.foxestechnology.com/login",
  },
  search: {
    label: "AI Search Agent",
    blurb: "A search and chat widget that answers visitors from your own tours.",
    blurbAr: "أداة بحث ومحادثة تجيب زوار موقعك من رحلاتك أنت.",
    signIn: PORTAL_SIGN_IN,
  },
  attractions: {
    label: "Attractions Network",
    blurb: "Websites and online booking for attractions and their resellers.",
    blurbAr: "مواقع وحجز إلكتروني للمعالم ووكلائها.",
  },
  airport: {
    label: "Airport Platform",
    blurb: "Online booking for airport transfers.",
    blurbAr: "حجز إلكتروني لرحلات المطار.",
  },
  support: {
    // The key stays "support": the portal files these requests under it.
    label: "FoxesConnect",
    blurb: "A shared inbox for your customer conversations, with an assistant that answers from your own knowledge and hands over to your team.",
    blurbAr: "بريد مشترك لمحادثات عملائك، مع مساعد يجيب من معرفتك ويحوّل المحادثة إلى فريقك.",
    signIn: PORTAL_SIGN_IN,
  },
} satisfies Record<string, Solution>;

export type SolutionKey = keyof typeof SOLUTIONS;

export const SOLUTION_KEYS = Object.keys(SOLUTIONS) as SolutionKey[];

export const DEFAULT_BLURB =
  "Booking, voice, search and support tools for tour and activity operators. Tell us which ones you need.";

export const DEFAULT_BLURB_AR =
  "أدوات حجز وصوت وبحث ودعم لمنظمي الرحلات والأنشطة. أخبرنا أيها تحتاج.";

/** The line under the heading, in the language the link asked for. */
export function blurbFor(solution: SolutionKey | null, locale: Locale): string {
  if (!solution) return locale === "ar" ? DEFAULT_BLURB_AR : DEFAULT_BLURB;
  const entry: Solution = SOLUTIONS[solution];
  return locale === "ar" ? entry.blurbAr : entry.blurb;
}

/** The sign-in page for an approved customer of `solution`, when that solution has one. */
export function signInFor(solution: SolutionKey | null): string | null {
  if (!solution) return null;
  const entry: Solution = SOLUTIONS[solution];
  return entry.signIn ?? null;
}

export type SearchParams = Record<string, string | string[] | undefined>;

const firstValue = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

/** The solution a link asks for, or null for none or an unknown one (prototype keys included). */
export function solutionFrom(value: string | string[] | undefined): SolutionKey | null {
  const key = firstValue(value).trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(SOLUTIONS, key) ? (key as SolutionKey) : null;
}

/**
 * The language of the page. Only ?lang=ar turns it into the Arabic, right-to-left page (AI Voice
 * sends Arabic visitors there); every other value, and no value at all, leaves it in English.
 */
export function localeFrom(value: string | string[] | undefined): Locale {
  return firstValue(value) === "ar" ? "ar" : "en";
}

/** The platform a link says the visitor came from (?source=, or ?from=), for the CRM's "Came from". */
export function sourceFrom(params: SearchParams): string {
  return (firstValue(params.source) || firstValue(params.from)).trim().toLowerCase().slice(0, 64);
}
