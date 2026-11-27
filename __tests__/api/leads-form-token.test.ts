/**
 * GET /api/leads/form-token — the ticket a sign-up form sends back with the address.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/leads/form-token/route';
import { createHash } from 'node:crypto';
import { POW_MAX, verifyFormToken, verifyProofOfWork } from '@/lib/signup-guard';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('GET /api/leads/form-token', () => {
  it('hands out a ticket this site signed, and tells browsers and caches not to keep it', async () => {
    vi.stubEnv('MAILGUN_API_KEY', 'test-key');
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
    const { token } = (await res.json()) as { token: string };
    expect(verifyFormToken(token, process.env, Date.now() + 5_000)).toMatchObject({ ok: true, enforced: true });
    expect(verifyFormToken(token, process.env, Date.now())).toEqual({ ok: false, reason: 'token_too_fast' });
  });

  it('hands out a puzzle that only this ticket\'s answer solves, and the person check key only when it is on', async () => {
    vi.stubEnv('MAILGUN_API_KEY', 'test-key');
    const { token, pow, turnstileSiteKey } = (await (await GET()).json()) as {
      token: string;
      pow: { algorithm: string; salt: string; challenge: string; max: number };
      turnstileSiteKey: string | null;
    };
    expect(pow).toMatchObject({ algorithm: 'SHA-256', max: POW_MAX });
    expect(pow.salt.startsWith(token.split('.').slice(0, 2).join('.'))).toBe(true);
    let answer = -1;
    for (let n = 0; n <= pow.max && answer < 0; n += 1) {
      if (createHash('sha256').update(`${pow.salt}${n}`).digest('hex') === pow.challenge) answer = n;
    }
    expect(answer).toBeGreaterThanOrEqual(0);
    expect(verifyProofOfWork(token.split('.')[1], answer)).toBe(true);
    expect(turnstileSiteKey).toBeNull();

    vi.stubEnv('TURNSTILE_SITE_KEY', 'public-site-key');
    expect(((await (await GET()).json()) as { turnstileSiteKey: unknown }).turnstileSiteKey).toBeNull();
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret-key');
    const body = await (await GET()).text();
    expect(JSON.parse(body).turnstileSiteKey).toBe('public-site-key');
    expect(body).not.toContain('secret-key');
  });

  it('gives a new ticket to every request', async () => {
    vi.stubEnv('MAILGUN_API_KEY', 'test-key');
    const first = (await (await GET()).json()) as { token: string };
    const second = (await (await GET()).json()) as { token: string };
    expect(first.token).not.toBe(second.token);
  });

  it('answers without a ticket when the site holds no secret to sign one', async () => {
    vi.stubEnv('MAILGUN_API_KEY', '');
    vi.stubEnv('LEADS_FORM_SECRET', '');
    vi.stubEnv('LEADS_BACKEND_TOKEN', '');
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ token: null, pow: null, turnstileSiteKey: null });
  });
});
