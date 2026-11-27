import { NextResponse } from 'next/server';
import { issueFormToken } from '@/lib/signup-guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Hands a sign-up form its ticket; POST /api/leads/magnet refuses a sign-up without one. */
export async function GET() {
  return NextResponse.json(
    { token: issueFormToken() },
    { headers: { 'Cache-Control': 'no-store, max-age=0', 'X-Robots-Tag': 'noindex' } },
  );
}
