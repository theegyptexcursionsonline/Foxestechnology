/**
 * Cloudflare Turnstile: a check, usually invisible, that the visitor is a person.
 *
 * Off until both keys are set in the site's settings (TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY).
 * Once on, a sign-up without a passing answer is refused, and so is one when Cloudflare cannot be
 * reached, so a bot cannot get through by making the check fail. The site key is public and is
 * handed to the page by GET /api/leads/form-token, so no rebuild is needed to switch it on.
 */
import type { Env } from '@/lib/lead-delivery';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export type TurnstileCheck = { ok: true; enforced: boolean } | { ok: false; reason: 'turnstile_missing' | 'turnstile_failed' | 'turnstile_unreachable' };

/** The public key the page renders the check with, or null when the check is off. */
export function turnstileSiteKey(env: Env = process.env): string | null {
  const site = (env.TURNSTILE_SITE_KEY ?? '').trim();
  const secret = (env.TURNSTILE_SECRET_KEY ?? '').trim();
  return site && secret ? site : null;
}

export async function verifyTurnstile(answer: unknown, ip: string | null, env: Env = process.env): Promise<TurnstileCheck> {
  const secret = (env.TURNSTILE_SECRET_KEY ?? '').trim();
  if (!secret || !turnstileSiteKey(env)) return { ok: true, enforced: false };
  if (typeof answer !== 'string' || !answer || answer.length > 2048) return { ok: false, reason: 'turnstile_missing' };

  const form = new URLSearchParams({ secret, response: answer });
  if (ip && ip !== 'unknown') form.set('remoteip', ip);
  try {
    const res = await fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return { ok: false, reason: 'turnstile_unreachable' };
    const data = (await res.json().catch(() => ({}))) as { success?: boolean; action?: string };
    if (data.success !== true) return { ok: false, reason: 'turnstile_failed' };
    if (data.action && data.action !== 'signup') return { ok: false, reason: 'turnstile_failed' };
    return { ok: true, enforced: true };
  } catch {
    return { ok: false, reason: 'turnstile_unreachable' };
  }
}
