/**
 * Email sign-ups on the marketing site: the coming-soon priority list ("Notify me" and its
 * exit pop-up) and the footer newsletter.
 *
 * They go to the same lead endpoint as the landing-page guides, which e-mails our team the
 * address (and forwards it to the CRM when that is configured). A sign-up only counts once
 * the endpoint confirms it, so no form ever says "you're on the list" or "subscribed" for an
 * address that was not recorded.
 */
export type EmailSignupResult = 'ok' | 'rate_limited' | 'address_not_accepted' | 'address_undeliverable' | 'error';

/** Name of the field no person sees or fills; a sign-up that arrives with it filled is refused. */
export const SIGNUP_TRAP_FIELD = 'website';

/** What the trap field of a submitted form holds (empty for a person). */
export function readSignupTrap(form: unknown): string {
  if (typeof HTMLFormElement === 'undefined' || !(form instanceof HTMLFormElement)) return '';
  const field = form.elements.namedItem(SIGNUP_TRAP_FIELD);
  return field instanceof HTMLInputElement ? field.value : '';
}

// The endpoint refuses a sign-up that comes without a ticket from /api/leads/form-token, or with
// one younger than two seconds or older than half an hour. Forms ask for the ticket when a visitor
// first touches them; the wait below only ever shows for someone faster than that.
const TICKET_MIN_AGE_MS = 2_300;
const TICKET_REFRESH_MS = 20 * 60 * 1000;

type Ticket = { token: string; at: number };
let ticket: Promise<Ticket | null> | null = null;

async function fetchTicket(): Promise<Ticket | null> {
  try {
    const res = await fetch('/api/leads/form-token', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as { token?: unknown };
    return typeof data.token === 'string' && data.token ? { token: data.token, at: Date.now() } : null;
  } catch {
    return null;
  }
}

/** Call when a visitor first touches a sign-up form, so the ticket is ready when they send. */
export function prepareEmailSignup(): void {
  if (typeof window === 'undefined' || ticket) return;
  ticket = fetchTicket();
}

/** A ticket the endpoint will accept now: fetched if missing or stale, and old enough. Used once. */
export async function takeSignupTicket(): Promise<string | undefined> {
  let current = ticket ? await ticket : null;
  if (!current || Date.now() - current.at > TICKET_REFRESH_MS) {
    ticket = fetchTicket();
    current = await ticket;
  }
  ticket = null;
  if (!current) return undefined;
  const wait = TICKET_MIN_AGE_MS - (Date.now() - current.at);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  return current.token;
}

export const PRIORITY_LIST_CATEGORY = 'coming-soon';
export const PRIORITY_LIST_MAGNET = 'Priority list';
export const NEWSLETTER_CATEGORY = 'newsletter';
export const NEWSLETTER_MAGNET = 'Footer newsletter';

export async function submitEmailSignup(
  email: string,
  { category, magnet, source, trap = '' }: { category: string; magnet: string; source?: string; trap?: string },
): Promise<EmailSignupResult> {
  try {
    const token = await takeSignupTicket();
    const res = await fetch('/api/leads/magnet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), category, magnet, locale: 'en', source, honeypot: trap, token }),
    });
    if (res.status === 429) return 'rate_limited';
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok) {
      if (data?.error === 'address_not_accepted' || data?.error === 'address_undeliverable') return data.error;
      return 'error';
    }
    return data?.ok ? 'ok' : 'error';
  } catch {
    return 'error';
  }
}

export function joinPriorityList(email: string, source?: string, trap?: string): Promise<EmailSignupResult> {
  return submitEmailSignup(email, { category: PRIORITY_LIST_CATEGORY, magnet: PRIORITY_LIST_MAGNET, source, trap });
}

export function joinNewsletter(email: string, source?: string, trap?: string): Promise<EmailSignupResult> {
  return submitEmailSignup(email, { category: NEWSLETTER_CATEGORY, magnet: NEWSLETTER_MAGNET, source, trap });
}

export const PRIORITY_LIST_MESSAGES = {
  success: 'You’re on the list. We’ll email you when access opens.',
  rate_limited: 'Too many attempts. Please wait a moment and try again.',
  address_not_accepted: 'We could not accept that address. Please use another one, or request access instead.',
  address_undeliverable: 'That address cannot receive email. Please check it for typos.',
  error: 'Something went wrong. Please try again in a moment.',
} as const;
