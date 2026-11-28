/**
 * Keeps automated sign-ups out of the team inbox (POST /api/leads/magnet).
 *
 * Every e-mail-only sign-up tells our team by e-mail, so a script that posts addresses to the
 * endpoint floods the inbox. Three checks stand in front of the send:
 *
 * 1. A form ticket. The page asks GET /api/leads/form-token for a signed, short-lived ticket when
 *    a visitor first touches a sign-up form and sends it back with the address. A request that
 *    never loaded the form has no ticket; one that answers faster than a person can type, or
 *    replays an old ticket, is refused.
 * 2. Machine-made addresses. Some providers ignore dots, and sign-up scripts scatter them
 *    through the name (j.an.edoe.x.4.2) so each attempt looks new. Those are refused.
 * 3. Repeats. The same mailbox (dots and +tags removed where the provider ignores them) is told
 *    to the team once, not once per spelling.
 *
 * The ticket is signed with a key derived from a secret the site already holds, so it needs no
 * new setting. With no secret configured at all the ticket check is off (and so is e-mail).
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Env } from '@/lib/lead-delivery';

/** A person needs longer than this between touching the form and sending it. */
export const FORM_TOKEN_MIN_AGE_MS = 2_000;
/** A ticket older than this is refused; the page fetches a new one before sending. */
export const FORM_TOKEN_MAX_AGE_MS = 30 * 60 * 1000;
/** How long one mailbox is remembered as already told to the team. */
export const REPEAT_WINDOW_MS = 24 * 60 * 60 * 1000;

const MAX_REMEMBERED = 5_000;

function signingKey(env: Env): Buffer | null {
  const seed = (env.LEADS_FORM_SECRET || env.MAILGUN_API_KEY || env.LEADS_BACKEND_TOKEN || '').trim();
  if (!seed) return null;
  return createHash('sha256').update(`foxes-signup-form:v1:${seed}`).digest();
}

/** Whether this site holds a secret to sign form tickets with (without one, tickets are not checked). */
export function formTicketsEnabled(env: Env = process.env): boolean {
  return signingKey(env) !== null;
}

function sign(key: Buffer, issuedAt: string, nonce: string): string {
  return createHmac('sha256', key).update(`${issuedAt}.${nonce}`).digest('base64url');
}

/**
 * The puzzle that comes with a ticket: find the whole number n (0 to POW_MAX) for which
 * SHA-256(salt + n) equals `challenge`. A browser solves it in about a second while the visitor
 * types; a script has to spend the same work on every attempt. The answer is derived from the
 * ticket and the site's secret, so the server keeps no state to check it.
 */
export const POW_MAX = 150_000;

export type ProofOfWork = { algorithm: 'SHA-256'; salt: string; challenge: string; max: number };

function powAnswer(key: Buffer, nonce: string): number {
  return createHmac('sha256', key).update(`pow:${nonce}`).digest().readUInt32BE(0) % (POW_MAX + 1);
}

/** The puzzle for a ticket this site issued, or null when there is no secret or the ticket is malformed. */
export function proofOfWorkFor(token: string, env: Env = process.env): ProofOfWork | null {
  const key = signingKey(env);
  const parts = token.split('.');
  if (!key || parts.length !== 3) return null;
  const salt = `${parts[0]}.${parts[1]}.`;
  const challenge = createHash('sha256').update(`${salt}${powAnswer(key, parts[1])}`).digest('hex');
  return { algorithm: 'SHA-256', salt, challenge, max: POW_MAX };
}

/** Whether `solution` solves the puzzle of a ticket that has already passed `verifyFormToken`. */
export function verifyProofOfWork(nonce: string, solution: unknown, env: Env = process.env): boolean {
  const key = signingKey(env);
  if (!key) return true;
  const n = typeof solution === 'number' ? solution : typeof solution === 'string' && /^\d{1,7}$/.test(solution) ? Number(solution) : NaN;
  return Number.isInteger(n) && n === powAnswer(key, nonce);
}

/** A new ticket, or null when the site holds no secret to sign one with. */
export function issueFormToken(env: Env = process.env, now: number = Date.now()): string | null {
  const key = signingKey(env);
  if (!key) return null;
  const issuedAt = Math.floor(now).toString(36);
  const nonce = randomBytes(12).toString('base64url');
  return `${issuedAt}.${nonce}.${sign(key, issuedAt, nonce)}`;
}

export type FormTokenRefusal =
  | 'token_missing'
  | 'token_malformed'
  | 'token_forged'
  | 'token_too_fast'
  | 'token_expired'
  | 'token_reused';

export type FormTokenCheck =
  | { ok: true; enforced: true; nonce: string; ageMs: number }
  | { ok: true; enforced: false }
  | { ok: false; reason: FormTokenRefusal };

/** Checks a ticket's signature and age. Single use is checked separately by `claimNonce`. */
export function verifyFormToken(token: unknown, env: Env = process.env, now: number = Date.now()): FormTokenCheck {
  const key = signingKey(env);
  if (!key) return { ok: true, enforced: false };
  if (typeof token !== 'string' || !token) return { ok: false, reason: 'token_missing' };
  if (token.length > 200) return { ok: false, reason: 'token_malformed' };

  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) {
    return { ok: false, reason: 'token_malformed' };
  }
  const [issuedAt, nonce, signature] = parts;
  const expected = Buffer.from(sign(key, issuedAt, nonce));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return { ok: false, reason: 'token_forged' };
  }

  const issued = parseInt(issuedAt, 36);
  if (!Number.isFinite(issued)) return { ok: false, reason: 'token_malformed' };
  const ageMs = now - issued;
  if (ageMs < FORM_TOKEN_MIN_AGE_MS) return { ok: false, reason: 'token_too_fast' };
  if (ageMs > FORM_TOKEN_MAX_AGE_MS) return { ok: false, reason: 'token_expired' };
  return { ok: true, enforced: true, nonce, ageMs };
}

/** Remembers keys for a while, forgetting the oldest when it grows. One per server instance. */
export class ShortMemory {
  private readonly seen = new Map<string, number>();

  constructor(private readonly ttlMs: number, private readonly max: number = MAX_REMEMBERED) {}

  has(key: string, now: number = Date.now()): boolean {
    const at = this.seen.get(key);
    if (at === undefined) return false;
    if (now - at > this.ttlMs) {
      this.seen.delete(key);
      return false;
    }
    return true;
  }

  add(key: string, now: number = Date.now()): void {
    if (this.seen.size >= this.max) {
      for (const [k, at] of this.seen) {
        if (now - at > this.ttlMs) this.seen.delete(k);
      }
      while (this.seen.size >= this.max) {
        const oldest = this.seen.keys().next().value;
        if (oldest === undefined) break;
        this.seen.delete(oldest);
      }
    }
    this.seen.delete(key);
    this.seen.set(key, now);
  }

  delete(key: string): void {
    this.seen.delete(key);
  }

  clear(): void {
    this.seen.clear();
  }
}

// Per server instance: a second instance has its own memory, so these narrow abuse rather than
// guarantee it. The ticket's signature and age are what every instance enforces alike.
/** Tickets already spent, so one ticket cannot carry a run of sign-ups. */
export const usedTickets = new ShortMemory(FORM_TOKEN_MAX_AGE_MS);
/** Mailboxes the team has already been told about, per list. */
export const toldMailboxes = new ShortMemory(REPEAT_WINDOW_MS);

/** Providers that deliver "a.b+c@…" and "ab@…" to the same mailbox. */
const DOTS_IGNORED = new Set(['gmail.com', 'googlemail.com']);

/** The mailbox an address reaches: lower-cased, and without dots and +tags where they are ignored. */
export function canonicalAddress(email: string): string {
  const lower = email.trim().toLowerCase();
  const at = lower.lastIndexOf('@');
  if (at < 1) return lower;
  let local = lower.slice(0, at);
  let domain = lower.slice(at + 1);
  if (DOTS_IGNORED.has(domain)) {
    local = local.split('+')[0].replace(/\./g, '');
    domain = 'gmail.com';
  }
  return `${local}@${domain}`;
}

/**
 * True for an address with dots scattered through it the way sign-up scripts write them:
 * on a provider that ignores dots, four or more dots, or three with at least two one-letter
 * pieces. "first.last" and "first.m.last" are untouched.
 */
export function looksMachineMade(email: string): boolean {
  const lower = email.trim().toLowerCase();
  const at = lower.lastIndexOf('@');
  if (at < 1 || !DOTS_IGNORED.has(lower.slice(at + 1))) return false;
  const pieces = lower.slice(0, at).split('+')[0].split('.');
  const dots = pieces.length - 1;
  if (dots >= 4) return true;
  const oneLetter = pieces.filter((p) => p.length === 1).length;
  return dots >= 3 && oneLetter >= 2;
}

/** A short fingerprint of a mailbox for the server log, so the log holds no addresses. */
export function addressFingerprint(email: string): string {
  return createHash('sha256').update(canonicalAddress(email)).digest('hex').slice(0, 12);
}
