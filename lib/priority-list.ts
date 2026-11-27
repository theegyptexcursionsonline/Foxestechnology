/**
 * Email sign-ups on the marketing site: the coming-soon priority list ("Notify me" and its
 * exit pop-up) and the footer newsletter.
 *
 * They go to the same lead endpoint as the landing-page guides, which e-mails our team the
 * address (and forwards it to the CRM when that is configured). A sign-up only counts once
 * the endpoint confirms it, so no form ever says "you're on the list" or "subscribed" for an
 * address that was not recorded.
 */
import { showPersonCheck, solveProofOfWork, takePersonCheck, type ProofOfWork } from '@/lib/signup-proof';

export type EmailSignupResult = 'ok' | 'rate_limited' | 'address_not_accepted' | 'address_undeliverable' | 'person_check' | 'error';

/** Name of the field no person sees or fills; a sign-up that arrives with it filled is refused. */
export const SIGNUP_TRAP_FIELD = 'website';

/** What the trap field of a submitted form holds (empty for a person). */
export function readSignupTrap(form: unknown): string {
  if (typeof HTMLFormElement === 'undefined' || !(form instanceof HTMLFormElement)) return '';
  const field = form.elements.namedItem(SIGNUP_TRAP_FIELD);
  return field instanceof HTMLInputElement ? field.value : '';
}

// The endpoint refuses a sign-up that comes without a ticket from /api/leads/form-token, with
// one younger than two seconds or older than half an hour, without the answer to the ticket's
// puzzle, or (when the site has it on) without a passing person check. Forms ask for all of it
// when a visitor first touches them, so it is ready by the time they send.
const TICKET_MIN_AGE_MS = 2_300;
const TICKET_REFRESH_MS = 20 * 60 * 1000;

type Ticket = { token: string; at: number; solution: Promise<number | null>; siteKey: string | null };
let ticket: Promise<Ticket | null> | null = null;

async function fetchTicket(): Promise<Ticket | null> {
  try {
    const res = await fetch('/api/leads/form-token', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as { token?: unknown; pow?: ProofOfWork | null; turnstileSiteKey?: unknown };
    if (typeof data.token !== 'string' || !data.token) return null;
    return {
      token: data.token,
      at: Date.now(),
      solution: data.pow ? solveProofOfWork(data.pow).catch(() => null) : Promise.resolve(null),
      siteKey: typeof data.turnstileSiteKey === 'string' && data.turnstileSiteKey ? data.turnstileSiteKey : null,
    };
  } catch {
    return null;
  }
}

function formOf(target: unknown): HTMLFormElement | null {
  if (typeof HTMLFormElement === 'undefined') return null;
  if (target instanceof HTMLFormElement) return target;
  return typeof Element !== 'undefined' && target instanceof Element ? target.closest('form') : null;
}

/**
 * Call when a visitor first touches a sign-up form (pass the event or the form), so the ticket,
 * its puzzle and the person check are ready when they send.
 */
export function prepareEmailSignup(from?: unknown): void {
  if (typeof window === 'undefined') return;
  const form = formOf(from && typeof from === 'object' && 'currentTarget' in from ? (from as { currentTarget: unknown }).currentTarget : from);
  if (!ticket) ticket = fetchTicket();
  if (form) {
    void ticket.then((t) => {
      if (t?.siteKey) showPersonCheck(form, t.siteKey);
    });
  }
}

export type SignupProof = { token?: string; pow?: number; turnstile?: string; needsPersonCheck?: boolean };

/** What the endpoint needs with a sign-up: a fresh ticket, old enough, its puzzle's answer, the person check. Used once. */
export async function takeSignupTicket(from?: unknown): Promise<SignupProof> {
  const form = formOf(from);
  let current = ticket ? await ticket : null;
  if (!current || Date.now() - current.at > TICKET_REFRESH_MS) {
    ticket = fetchTicket();
    current = await ticket;
  }
  ticket = null;
  if (!current) return {};
  if (current.siteKey && form) showPersonCheck(form, current.siteKey);
  const [solution, turnstile] = await Promise.all([current.solution, current.siteKey ? takePersonCheck(form) : Promise.resolve(null)]);
  // The check is on and the visitor has not passed it yet: send nothing, ask them to tick the box.
  if (current.siteKey && !turnstile) return { needsPersonCheck: true };
  const wait = TICKET_MIN_AGE_MS - (Date.now() - current.at);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  return { token: current.token, pow: solution ?? undefined, turnstile: turnstile ?? undefined };
}

export const PRIORITY_LIST_CATEGORY = 'coming-soon';
export const PRIORITY_LIST_MAGNET = 'Priority list';
export const NEWSLETTER_CATEGORY = 'newsletter';
export const NEWSLETTER_MAGNET = 'Footer newsletter';

export async function submitEmailSignup(
  email: string,
  { category, magnet, source, trap = '', form }: { category: string; magnet: string; source?: string; trap?: string; form?: unknown },
): Promise<EmailSignupResult> {
  try {
    const { needsPersonCheck, ...proof } = await takeSignupTicket(form);
    if (needsPersonCheck) return 'person_check';
    const res = await fetch('/api/leads/magnet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), category, magnet, locale: 'en', source, honeypot: trap, ...proof }),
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

export function joinPriorityList(email: string, source?: string, trap?: string, form?: unknown): Promise<EmailSignupResult> {
  return submitEmailSignup(email, { category: PRIORITY_LIST_CATEGORY, magnet: PRIORITY_LIST_MAGNET, source, trap, form });
}

export function joinNewsletter(email: string, source?: string, trap?: string, form?: unknown): Promise<EmailSignupResult> {
  return submitEmailSignup(email, { category: NEWSLETTER_CATEGORY, magnet: NEWSLETTER_MAGNET, source, trap, form });
}

export const PRIORITY_LIST_MESSAGES = {
  success: 'You’re on the list. We’ll email you when access opens.',
  rate_limited: 'Too many attempts. Please wait a moment and try again.',
  address_not_accepted: 'We could not accept that address. Please use another one, or request access instead.',
  address_undeliverable: 'That address cannot receive email. Please check it for typos.',
  person_check: 'Please tick “Verify you are human” above, then press the button again.',
  error: 'Something went wrong. Please try again in a moment.',
} as const;
