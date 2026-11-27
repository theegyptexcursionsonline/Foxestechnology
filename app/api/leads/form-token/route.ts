import { NextResponse } from 'next/server';
import { issueFormToken, proofOfWorkFor } from '@/lib/signup-guard';
import { turnstileSiteKey } from '@/lib/turnstile';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Hands a sign-up form its ticket, the small puzzle that comes with it, and the public key of the
 * person check when that is on. POST /api/leads/magnet refuses a sign-up without them.
 */
export async function GET() {
  const token = issueFormToken();
  return NextResponse.json(
    { token, pow: token ? proofOfWorkFor(token) : null, turnstileSiteKey: turnstileSiteKey() },
    { headers: { 'Cache-Control': 'no-store, max-age=0', 'X-Robots-Tag': 'noindex' } },
  );
}
