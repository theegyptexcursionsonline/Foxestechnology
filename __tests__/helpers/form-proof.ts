import { createHash } from 'node:crypto';
import { issueFormToken, proofOfWorkFor } from '@/lib/signup-guard';

/** A form ticket as the page would hold it: issued by this site `ageMs` ago. */
export const ticket = (ageMs = 5_000) => issueFormToken(process.env, Date.now() - ageMs) ?? undefined;

/** Solves a ticket's puzzle the way the browser does. */
export function solve(token: string | undefined): number | undefined {
  const pow = token ? proofOfWorkFor(token) : null;
  if (!pow) return undefined;
  for (let n = 0; n <= pow.max; n += 1) {
    if (createHash('sha256').update(`${pow.salt}${n}`).digest('hex') === pow.challenge) return n;
  }
  return undefined;
}

/** A ticket and its puzzle's answer, as a form sends them. */
export const proof = (ageMs = 5_000) => {
  const token = ticket(ageMs);
  return { token, pow: solve(token) };
};

/** Cloudflare's answer to a person-check verification. */
export const cloudflare = (answer: unknown) => ({ ok: true, status: 200, json: async () => answer, text: async () => '' });
