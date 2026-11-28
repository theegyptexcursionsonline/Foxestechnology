/**
 * The person checks every public form that tells our team about a visitor runs before it sends
 * anything: e-mail sign-ups (POST /api/leads/magnet), "Ask for a demo" (POST /api/leads) and
 * request access (POST /api/request-access).
 *
 * 1. A signed, single-use form ticket from GET /api/leads/form-token, 2 s to 30 min old.
 * 2. The answer to the ticket's small puzzle, which the browser solves while the visitor types.
 * 3. Cloudflare Turnstile's answer, verified with Cloudflare from the server.
 *
 * Any failure refuses the request before a notice is sent or the request is passed on.
 * `requireAll` makes a missing setting a refusal too: a production form that tells the team
 * about a visitor must never run unchecked because a key went missing from the hosting settings.
 */
import type { Env } from '@/lib/lead-delivery';
import { formTicketsEnabled, usedTickets, verifyFormToken, verifyProofOfWork, type FormTokenRefusal } from '@/lib/signup-guard';
import { turnstileSiteKey, verifyTurnstile } from '@/lib/turnstile';

export type FormProofRefusal =
  | FormTokenRefusal
  | 'pow_wrong'
  | 'turnstile_missing'
  | 'turnstile_failed'
  | 'turnstile_unreachable'
  | 'tickets_not_configured'
  | 'turnstile_not_configured';

export type FormProofCheck = { ok: true } | { ok: false; reason: FormProofRefusal };

/** Reads `token`, `pow` and `turnstile` from a posted body and checks all three, in that order. */
export async function checkFormProof(
  body: Record<string, unknown>,
  ip: string | null,
  { requireAll = false, env = process.env }: { requireAll?: boolean; env?: Env } = {},
): Promise<FormProofCheck> {
  if (requireAll && !formTicketsEnabled(env)) return { ok: false, reason: 'tickets_not_configured' };
  if (requireAll && !turnstileSiteKey(env)) return { ok: false, reason: 'turnstile_not_configured' };

  const ticket = verifyFormToken(body.token, env);
  if (!ticket.ok) return { ok: false, reason: ticket.reason };
  if (ticket.enforced) {
    if (usedTickets.has(ticket.nonce)) return { ok: false, reason: 'token_reused' };
    // Spent before the slower checks, so two requests carrying one ticket cannot both pass.
    usedTickets.add(ticket.nonce);
    if (!verifyProofOfWork(ticket.nonce, body.pow, env)) return { ok: false, reason: 'pow_wrong' };
  }
  const person = await verifyTurnstile(body.turnstile, ip, env);
  if (!person.ok) return { ok: false, reason: person.reason };
  return { ok: true };
}

/** True where a missing setting must refuse rather than let a form through unchecked. */
export function isProductionSite(env: Env = process.env): boolean {
  return env.NODE_ENV === 'production';
}
