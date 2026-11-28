/**
 * POST /api/leads — the enquiry form on the operator, AI Voice and AI Search pages.
 *
 * It e-mails our team and forwards to the lead backend when one is configured. The visitor is
 * told "request received" only when at least one of the two took the lead; when both fail the
 * answer is an error, never a false success. Both providers are faked here: nothing is sent.
 */
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/leads/route';
import { issueFormToken, usedTickets } from '@/lib/signup-guard';
import { cloudflare, proof, solve, ticket } from '../helpers/form-proof';

let ipCounter = 0;
const freshIp = () => `203.0.113.${(ipCounter += 1)}`;

const VALID = {
  name: 'Test Operator',
  business: 'Example Charters',
  whatsapp: '+20 100 555 0100',
  monthlyBookings: 'lt-50',
  category: 'boat-operators',
  locale: 'en',
  source: '/operators/boat-operators',
  honeypot: '',
};

/** Posts as the form does, with its ticket and puzzle answer; `raw` posts the body exactly as given. */
function post(body: unknown, ip = freshIp(), { raw = false }: { raw?: boolean } = {}) {
  const sent = raw || typeof body !== 'object' || body === null ? body : { ...proof(), ...body };
  return POST(
    new NextRequest('http://localhost/api/leads', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, 'user-agent': 'vitest' },
      body: typeof sent === 'string' ? sent : JSON.stringify(sent),
    }),
  );
}

const HOSTILE = { ...VALID, business: 'Example\r\nBcc: x@evil.example <script>x</script>', utm: { utm_source: 'ad\n<script>', evil: 'x'.repeat(5000) } };

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  usedTickets.clear();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('POST /api/leads', () => {
  it('e-mails our team and confirms, with the visitor’s details and no reply-time promise', async () => {
    vi.stubEnv('MAILGUN_API_KEY', 'test-key');
    vi.stubEnv('MAILGUN_DOMAIN', 'mail.example.test');
    vi.stubEnv('LEADS_NOTIFY_TO', 'team@foxes.example.test');
    fetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => 'queued' });

    const res = await post(VALID);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.mailgun.net/v3/mail.example.test/messages');
    const sent = new URLSearchParams(init.body as string);
    expect(sent.getAll('to')).toEqual(['team@foxes.example.test']);
    expect(sent.get('text')).toContain('Example Charters');
    expect(sent.get('text')).toContain('+20 100 555 0100');
    expect(sent.get('html')).not.toMatch(/within 1 hour|SLA/i);
  });

  it('forwards to the lead backend with its token when one is configured', async () => {
    vi.stubEnv('LEADS_BACKEND_URL', 'https://leads.example.test/in');
    vi.stubEnv('LEADS_BACKEND_TOKEN', 'backend-token');
    fetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => '' });

    const res = await post({ ...VALID, locale: 'ar' });

    expect(res.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://leads.example.test/in');
    expect(init.headers.Authorization).toBe('Bearer backend-token');
    expect(JSON.parse(init.body)).toMatchObject({ business: 'Example Charters', locale: 'ar' });
  });

  it('still confirms when the e-mail fails but the backend took the lead', async () => {
    vi.stubEnv('MAILGUN_API_KEY', 'test-key');
    vi.stubEnv('MAILGUN_DOMAIN', 'mail.example.test');
    vi.stubEnv('LEADS_BACKEND_URL', 'https://leads.example.test/in');
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('mailgun')
        ? { ok: false, status: 500, text: async () => 'down' }
        : { ok: true, status: 200, text: async () => '' },
    );

    const res = await post(VALID);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('answers with an error, not a success, when nothing took the lead', async () => {
    vi.stubEnv('MAILGUN_API_KEY', 'test-key');
    vi.stubEnv('MAILGUN_DOMAIN', 'mail.example.test');
    vi.stubEnv('LEADS_BACKEND_URL', 'https://leads.example.test/in');
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes('mailgun')) return { ok: false, status: 401, text: async () => 'forbidden' };
      throw new Error('connection refused');
    });

    const res = await post(VALID);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ ok: false, error: 'delivery_failed' });
  });

  it('answers with an error when no delivery is configured at all', async () => {
    const res = await post(VALID);
    expect(res.status).toBe(502);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['a missing field', { ...VALID, business: '' }, 'Missing field: business'],
    ['a one-letter name', { ...VALID, name: 'A' }, 'Invalid name'],
    ['a number that is not a phone number', { ...VALID, whatsapp: 'call me' }, 'Invalid WhatsApp number'],
    ['a filled-in trap field', { ...VALID, honeypot: 'https://spam.example' }, 'Bot detected'],
    ['a body that is not an object', 'null', 'Invalid payload'],
    ['a page name that is not one of ours', { ...VALID, category: 'Boat Operators <b>' }, 'Invalid category'],
    ['an over-long monthly figure', { ...VALID, monthlyBookings: '9'.repeat(50) }, 'Invalid monthly bookings'],
  ])('refuses %s and sends nothing', async (_label, body, error) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a body that is not JSON', async () => {
    const res = await post('{not json');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: 'invalid_json' });
  });

  it('stops the sixth request from one address within a minute, and only that address', async () => {
    const ip = freshIp();
    for (let i = 0; i < 5; i += 1) expect((await post({ ...VALID, name: '' }, ip)).status).toBe(400);
    const sixth = await post(VALID, ip);
    expect(sixth.status).toBe(429);
    expect(await sixth.json()).toEqual({ ok: false, error: 'rate_limited' });
    expect((await post({ ...VALID, name: '' })).status).toBe(400);
  });

  describe('destination', () => {
    beforeEach(() => {
      vi.stubEnv('MAILGUN_API_KEY', 'test-key');
      vi.stubEnv('MAILGUN_DOMAIN', 'mail.example.test');
      fetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => 'queued' });
    });

    it('goes only to the configured team inbox, never to an address in the code', async () => {
      vi.stubEnv('LEADS_NOTIFY_TO', ' Sales@Foxes.Example.test , ops@foxes.example.test ');
      expect((await post(VALID)).status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const sent = new URLSearchParams(fetchMock.mock.calls[0][1].body as string);
      expect(sent.getAll('to')).toEqual(['sales@foxes.example.test', 'ops@foxes.example.test']);
      expect(sent.get('cc')).toBeNull();
      expect(sent.get('bcc')).toBeNull();
      expect(sent.get('from')).toMatch(/@mail\.example\.test>$/);
    });

    it.each([
      ['no inbox is set', ''],
      ['the inbox setting is not an address', 'sales-team'],
      ['one of the inboxes is malformed', 'sales@foxes.example.test, nope'],
    ])('sends nothing and answers with an error when %s', async (_label, value) => {
      vi.stubEnv('LEADS_NOTIFY_TO', value);
      const res = await post(VALID);
      expect(res.status).toBe(502);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('refuses an inbox outside the allowed domains', async () => {
      vi.stubEnv('LEADS_NOTIFY_TO', 'someone@outside.example');
      vi.stubEnv('LEADS_NOTIFY_ALLOWED_DOMAINS', 'foxes.example.test');
      expect((await post(VALID)).status).toBe(502);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('uses the configured provider address for a regional provider', async () => {
      vi.stubEnv('LEADS_NOTIFY_TO', 'team@foxes.example.test');
      vi.stubEnv('MAILGUN_API_BASE', 'https://api.eu.mailgun.net/');
      expect((await post(VALID)).status).toBe(200);
      expect(fetchMock.mock.calls[0][0]).toBe('https://api.eu.mailgun.net/v3/mail.example.test/messages');
    });

    it('answers with an error, not a success, when the provider cannot be reached', async () => {
      vi.stubEnv('LEADS_NOTIFY_TO', 'team@foxes.example.test');
      fetchMock.mockRejectedValue(new Error('connect ECONNREFUSED'));
      const res = await post(VALID);
      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({ ok: false, error: 'delivery_failed' });
    });

    it('keeps visitor line breaks and markup out of the subject and the message', async () => {
      vi.stubEnv('LEADS_NOTIFY_TO', 'team@foxes.example.test');
      expect((await post(HOSTILE)).status).toBe(200);
      const sent = new URLSearchParams(fetchMock.mock.calls[0][1].body as string);
      expect(sent.get('subject')).not.toMatch(/[\r\n]/);
      expect(sent.get('html')).not.toContain('<script>');
      expect(sent.get('text')!.length).toBeLessThan(3000);
    });
  });
});

describe('POST /api/leads: only a person at our form reaches the team', () => {
  const MAIL = () => {
    vi.stubEnv('MAILGUN_API_KEY', 'test-key');
    vi.stubEnv('MAILGUN_DOMAIN', 'mail.example.test');
    vi.stubEnv('LEADS_NOTIFY_TO', 'team@foxes.example.test');
  };
  const sentToTeam = () => fetchMock.mock.calls.filter(([url]) => !String(url).includes('turnstile'));

  beforeEach(() => {
    MAIL();
    fetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => 'queued' });
  });

  it('takes an enquiry with a good ticket and puzzle answer', async () => {
    const res = await post(VALID);
    expect(res.status).toBe(200);
    expect(sentToTeam()).toHaveLength(1);
  });

  it.each([
    ['no ticket (posted straight to the endpoint)', () => ({})],
    ['a made-up ticket', () => ({ token: 'abc.def.ghi' })],
    ['a ticket signed by someone else', () => ({ token: issueFormToken({ MAILGUN_API_KEY: 'other-key' }, Date.now() - 5_000) })],
    ['a ticket sent back faster than a person can type', () => ({ token: ticket(200) })],
    ['a ticket that has expired', () => ({ token: ticket(31 * 60 * 1000) })],
    ['a good ticket without its puzzle answer', () => ({ token: ticket() })],
    ['a good ticket with a wrong puzzle answer', () => { const t = ticket(); return { token: t, pow: ((solve(t) ?? 0) + 1) % 150_001 }; }],
  ])('refuses an enquiry with %s and e-mails nobody', async (_label, make) => {
    const res = await post({ ...VALID, ...make() }, freshIp(), { raw: true });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: 'verification_failed' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lets one ticket carry one enquiry only (a replayed ticket is refused and sends nothing)', async () => {
    const once = proof();
    expect((await post({ ...VALID, ...once }, freshIp(), { raw: true })).status).toBe(200);
    const again = await post({ ...VALID, business: 'Second Charters', ...once }, freshIp(), { raw: true });
    expect(again.status).toBe(400);
    expect(await again.json()).toEqual({ ok: false, error: 'verification_failed' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('logs why it refused without the visitor’s name, business or number', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await post(VALID, freshIp(), { raw: true });
    const line = warn.mock.calls.map((c) => c.join(' ')).find((l) => l.includes('[leads] refused'))!;
    expect(line).toContain('token_missing');
    for (const personal of [VALID.name, VALID.business, VALID.whatsapp]) expect(line).not.toContain(personal);
  });

  describe('with Cloudflare’s person check switched on', () => {
    beforeEach(() => {
      vi.stubEnv('TURNSTILE_SITE_KEY', 'site-key');
      vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret-key');
    });

    it('takes an enquiry Cloudflare confirms, checking the answer from the server first', async () => {
      fetchMock.mockImplementation(async (url: string) =>
        url.includes('turnstile') ? cloudflare({ success: true, action: 'signup' }) : { ok: true, status: 200, text: async () => 'queued' },
      );
      const ip = freshIp();
      expect((await post({ ...VALID, turnstile: 'person-answer' }, ip)).status).toBe(200);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
      expect(Object.fromEntries(new URLSearchParams(init.body as string))).toEqual({ secret: 'secret-key', response: 'person-answer', remoteip: ip });
      expect(sentToTeam()).toHaveLength(1);
    });

    it.each([
      ['no person check at all', undefined, () => cloudflare({ success: true })],
      ['a person check Cloudflare rejects', 'bot-answer', () => cloudflare({ success: false, 'error-codes': ['invalid-input-response'] })],
      ['a person check Cloudflare says was already used', 'used-answer', () => cloudflare({ success: false, 'error-codes': ['timeout-or-duplicate'] })],
      ['a person check made for another form', 'other-answer', () => cloudflare({ success: true, action: 'login' })],
      ['Cloudflare answering with an error', 'answer', () => ({ ok: false, status: 500, json: async () => ({}) })],
    ])('refuses an enquiry with %s and e-mails nobody', async (_label, answer, reply) => {
      fetchMock.mockImplementation(async () => reply());
      const res = await post({ ...VALID, turnstile: answer });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: 'verification_failed' });
      expect(sentToTeam()).toHaveLength(0);
    });

    it('refuses, rather than lets through, when Cloudflare cannot be reached', async () => {
      fetchMock.mockRejectedValue(new Error('connect ETIMEDOUT'));
      const res = await post({ ...VALID, turnstile: 'answer' });
      expect(res.status).toBe(400);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  it.each([
    ['the person check keys', () => {}],
    ['the ticket secret', () => {
      vi.stubEnv('MAILGUN_API_KEY', '');
      vi.stubEnv('LEADS_BACKEND_URL', 'https://leads.example.test/in');
      vi.stubEnv('TURNSTILE_SITE_KEY', 'site-key');
      vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret-key');
    }],
  ])('on the live site, refuses every enquiry when %s are missing, rather than run unchecked', async (_label, setup) => {
    vi.stubEnv('NODE_ENV', 'production');
    setup();
    const res = await post({ ...VALID, turnstile: 'answer' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: 'verification_failed' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stops the sixth enquiry from one address within a minute before checking anything, and sends nothing for it', async () => {
    const ip = freshIp();
    for (let i = 0; i < 5; i += 1) expect((await post(VALID, ip)).status).toBe(200);
    const sixth = await post(VALID, ip);
    expect(sixth.status).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
});
