/**
 * Checks that a sign-up address can actually receive e-mail before the team is told about it.
 *
 * - The address is well formed (RFC 5321 lengths, valid domain labels, a real top-level name).
 * - It is not a throwaway inbox (the `mailchecker` list of disposable providers).
 * - Its domain exists and accepts mail: it publishes a mail server (MX), or, with no MX, an
 *   address record that takes mail directly (RFC 5321 §5.1). A "null MX" (RFC 7505), which
 *   says the domain takes no mail, is refused.
 *
 * What this cannot prove: that one mailbox exists at a large provider. Gmail and Outlook answer
 * every mailbox probe alike, and probing them gets the sending address blocked, so we do not.
 * Only a confirmation link sent to the address proves a person owns it.
 *
 * When the name servers do not answer in time the address is let through, marked unverified, so
 * a person is never turned away because of a slow lookup; the team notice says so.
 */
import { promises as dns } from 'node:dns';
import MailChecker from 'mailchecker';

export type EmailRefusal = 'malformed' | 'disposable' | 'domain_not_found' | 'no_mail_server';

export type EmailCheck =
  | { ok: true; verified: true; via: 'mx' | 'address'; host: string }
  | { ok: true; verified: false; reason: 'lookup_failed' }
  | { ok: false; reason: EmailRefusal };

/** The lookups used, kept on one object so tests can stand in for the name servers. */
export const emailDns = {
  resolveMx: (domain: string) => dns.resolveMx(domain),
  resolve4: (domain: string) => dns.resolve4(domain),
  resolve6: (domain: string) => dns.resolve6(domain),
};

const LOOKUP_TIMEOUT_MS = 3_000;
const CACHE_MS = 60 * 60 * 1000;
const CACHE_MAX = 2_000;

type DomainResult =
  | { kind: 'mail'; via: 'mx' | 'address'; host: string }
  | { kind: 'refused'; reason: 'domain_not_found' | 'no_mail_server' }
  | { kind: 'unknown' };

const domainCache = new Map<string, { at: number; result: DomainResult }>();

/** For tests: forget remembered domain lookups. */
export function clearEmailDomainCache(): void {
  domainCache.clear();
}

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const LOCAL = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;

function splitAddress(email: string): { local: string; domain: string } | null {
  const lower = email.trim().toLowerCase();
  if (lower.length > 254) return null;
  const at = lower.lastIndexOf('@');
  if (at < 1 || at === lower.length - 1) return null;
  const local = lower.slice(0, at);
  const domain = lower.slice(at + 1).replace(/\.$/, '');
  if (local.length > 64 || !LOCAL.test(local)) return null;
  const labels = domain.split('.');
  if (labels.length < 2 || domain.length > 253 || !labels.every((l) => LABEL.test(l))) return null;
  if (!/^[a-z]{2,63}$/.test(labels[labels.length - 1]) && !/^xn--[a-z0-9-]+$/.test(labels[labels.length - 1])) return null;
  return { local, domain };
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error('lookup timed out'), { code: 'ETIMEOUT' })), LOOKUP_TIMEOUT_MS);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

const code = (err: unknown) => (err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '');
/** The name servers answered: the domain does not exist. */
const isMissing = (err: unknown) => code(err) === 'ENOTFOUND';
/** The name servers answered: the domain exists but has no record of this kind. */
const isEmpty = (err: unknown) => code(err) === 'ENODATA';

async function hasAddress(domain: string): Promise<'yes' | 'no' | 'unknown'> {
  const answers = await Promise.allSettled([withTimeout(emailDns.resolve4(domain)), withTimeout(emailDns.resolve6(domain))]);
  if (answers.some((a) => a.status === 'fulfilled' && a.value.length > 0)) return 'yes';
  return answers.every((a) => a.status === 'rejected' && (isEmpty(a.reason) || isMissing(a.reason))) ? 'no' : 'unknown';
}

async function lookUpDomain(domain: string): Promise<DomainResult> {
  try {
    const records = await withTimeout(emailDns.resolveMx(domain));
    const servers = records.filter((r) => r.exchange && r.exchange !== '.');
    if (records.length > 0 && servers.length === 0) return { kind: 'refused', reason: 'no_mail_server' }; // null MX
    if (servers.length > 0) {
      const best = [...servers].sort((a, b) => a.priority - b.priority)[0];
      return { kind: 'mail', via: 'mx', host: best.exchange };
    }
  } catch (err) {
    if (isMissing(err)) return { kind: 'refused', reason: 'domain_not_found' };
    if (!isEmpty(err)) return { kind: 'unknown' };
  }
  // No MX: the domain may still take mail at its own address.
  const direct = await hasAddress(domain);
  if (direct === 'yes') return { kind: 'mail', via: 'address', host: domain };
  return direct === 'no' ? { kind: 'refused', reason: 'no_mail_server' } : { kind: 'unknown' };
}

async function domainResult(domain: string, now: number): Promise<DomainResult> {
  const cached = domainCache.get(domain);
  if (cached && now - cached.at < CACHE_MS) return cached.result;
  const result = await lookUpDomain(domain);
  if (result.kind !== 'unknown') {
    if (domainCache.size >= CACHE_MAX) domainCache.delete(domainCache.keys().next().value as string);
    domainCache.set(domain, { at: now, result });
  }
  return result;
}

/** Whether the address can receive e-mail; see the file comment for what this does and does not prove. */
export async function verifyEmailAddress(email: string, now: number = Date.now()): Promise<EmailCheck> {
  const parts = splitAddress(email);
  if (!parts) return { ok: false, reason: 'malformed' };
  if (!MailChecker.isValid(`${parts.local}@${parts.domain}`)) return { ok: false, reason: 'disposable' };
  const result = await domainResult(parts.domain, now);
  if (result.kind === 'refused') return { ok: false, reason: result.reason };
  if (result.kind === 'unknown') return { ok: true, verified: false, reason: 'lookup_failed' };
  return { ok: true, verified: true, via: result.via, host: result.host };
}

/** One line for the team notice saying what was checked. */
export function describeEmailCheck(check: EmailCheck): string {
  if (!check.ok) return `Refused (${check.reason})`;
  if (!check.verified) return 'Not checked: the domain lookup did not answer in time';
  return check.via === 'mx'
    ? `Domain accepts e-mail (mail server ${check.host}); not a throwaway inbox`
    : 'Domain accepts e-mail at its own address; not a throwaway inbox';
}
