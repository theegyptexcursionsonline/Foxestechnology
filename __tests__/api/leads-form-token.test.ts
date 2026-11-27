/**
 * GET /api/leads/form-token — the ticket a sign-up form sends back with the address.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/leads/form-token/route';
import { verifyFormToken } from '@/lib/signup-guard';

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
    expect(await res.json()).toEqual({ token: null });
  });
});
