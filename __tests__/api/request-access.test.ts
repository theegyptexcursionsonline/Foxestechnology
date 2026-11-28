/**
 * POST /api/request-access — the request form's only job is to hand the request to the
 * customer-relationship system and tell the visitor honestly what it answered. The system is
 * faked here and pointed at an address that does not exist, so nothing can reach the real one.
 */
import { NextRequest } from 'next/server';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { issueFormToken, usedTickets } from '@/lib/signup-guard';
import { clearEmailDomainCache, emailDns } from '@/lib/email-verify';
import { cloudflare, proof, solve, ticket } from '../helpers/form-proof';

const CRM = 'http://crm.invalid/api/access-request';
let POST: (request: NextRequest) => Promise<Response>;

beforeAll(async () => {
  // The address is read once, when the route loads.
  vi.stubEnv('CRM_ACCESS_REQUEST_URL', CRM);
  ({ POST } = await import('@/app/api/request-access/route'));
});

let ipCounter = 0;
const freshIp = () => `192.0.2.${(ipCounter += 1)}`;

const REQUEST = { name: 'Test Operator', email: 'qa@example.com', company: 'Example Tours', solutions: ['booking'], source: 'foxestechnology' };

/** Posts as the form does, with its ticket and puzzle answer; `raw` posts the body exactly as given. */
function post(body: unknown, ip = freshIp(), { raw = false }: { raw?: boolean } = {}) {
  const sent = raw || typeof body !== 'object' || body === null ? body : { ...proof(), ...body };
  return POST(
    new NextRequest('http://localhost/api/request-access', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, 'user-agent': 'vitest' },
      body: typeof sent === 'string' ? sent : JSON.stringify(sent),
    }),
  );
}

const fetchMock = vi.fn();
/** Name-server answers: every domain has a mail server unless a test says otherwise. */
const mxFor = vi.fn();
const dnsError = (code: string) => Object.assign(new Error(code), { code });

beforeEach(() => {
  fetchMock.mockReset();
  usedTickets.clear();
  clearEmailDomainCache();
  mxFor.mockReset();
  mxFor.mockResolvedValue([{ exchange: 'mx.mail.example.test', priority: 10 }]);
  vi.spyOn(emailDns, 'resolveMx').mockImplementation((domain: string) => mxFor(domain));
  vi.spyOn(emailDns, 'resolve4').mockRejectedValue(dnsError('ENODATA'));
  vi.spyOn(emailDns, 'resolve6').mockRejectedValue(dnsError('ENODATA'));
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  // Tickets are signed with a secret the site holds; tests use a made-up one.
  vi.stubEnv('LEADS_FORM_SECRET', 'test-form-secret');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('POST /api/request-access', () => {
  it('hands the request over unchanged and passes the answer back', async () => {
    fetchMock.mockResolvedValue({ status: 201, json: async () => ({ ok: true, id: 'lead-1' }) });

    const res = await post(REQUEST);

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true, id: 'lead-1' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(CRM);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(REQUEST);
  });

  it('passes a refusal back with its reason, so the form can show it', async () => {
    fetchMock.mockResolvedValue({ status: 422, json: async () => ({ error: 'Please use a work email.' }) });
    const res = await post(REQUEST);
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: 'Please use a work email.' });
  });

  it('keeps the failure status when the answer is not JSON', async () => {
    fetchMock.mockResolvedValue({ status: 500, json: async () => { throw new Error('not json'); } });
    const res = await post(REQUEST);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({});
  });

  it('says the request could not be submitted when the system cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('connect ECONNREFUSED'));
    const res = await post(REQUEST);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Could not submit your request. Please try again.' });
  });

  it('refuses a body that is not JSON without calling the system', async () => {
    const res = await post('{oops');
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stops the ninth request from one address within fifteen minutes, and only that address', async () => {
    fetchMock.mockResolvedValue({ status: 200, json: async () => ({ ok: true }) });
    const ip = freshIp();
    for (let i = 0; i < 8; i += 1) expect((await post(REQUEST, ip)).status).toBe(200);
    const ninth = await post(REQUEST, ip);
    expect(ninth.status).toBe(429);
    expect((await ninth.json()).error).toMatch(/too many requests/i);
    expect(fetchMock).toHaveBeenCalledTimes(8);
    expect((await post(REQUEST)).status).toBe(200);
  });
});

describe('POST /api/request-access: only a person at our form reaches the team', () => {
  const crmCalls = () => fetchMock.mock.calls.filter(([url]) => url === CRM);
  const OK = { status: 201, json: async () => ({ ok: true, id: 'lead-1' }) };

  beforeEach(() => {
    fetchMock.mockImplementation(async () => OK);
  });

  it('passes a request with a good ticket on, without the check fields', async () => {
    const res = await post({ ...REQUEST, honeypot: '' });
    expect(res.status).toBe(201);
    expect(crmCalls()).toHaveLength(1);
    expect(JSON.parse(crmCalls()[0][1].body)).toEqual(REQUEST);
  });

  it.each([
    ['no ticket (posted straight to the endpoint)', () => ({})],
    ['a made-up ticket', () => ({ token: 'abc.def.ghi' })],
    ['a ticket signed by someone else', () => ({ token: issueFormToken({ LEADS_FORM_SECRET: 'other' }, Date.now() - 5_000) })],
    ['a ticket sent back faster than a person can type', () => ({ token: ticket(200) })],
    ['a ticket that has expired', () => ({ token: ticket(31 * 60 * 1000) })],
    ['a good ticket without its puzzle answer', () => ({ token: ticket() })],
    ['a good ticket with a wrong puzzle answer', () => { const t = ticket(); return { token: t, pow: ((solve(t) ?? 0) + 1) % 150_001 }; }],
  ])('refuses a request with %s and never calls the CRM', async (_label, make) => {
    const res = await post({ ...REQUEST, ...make() }, freshIp(), { raw: true });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code: 'verification_failed', error: expect.stringMatching(/could not confirm this request came from a person/) });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lets one ticket carry one request only (a replayed ticket is refused and the CRM is not called again)', async () => {
    const once = proof();
    expect((await post({ ...REQUEST, ...once }, freshIp(), { raw: true })).status).toBe(201);
    const again = await post({ ...REQUEST, ...once }, freshIp(), { raw: true });
    expect(again.status).toBe(400);
    expect(crmCalls()).toHaveLength(1);
  });

  it('refuses a filled-in trap field and never calls the CRM', async () => {
    const res = await post({ ...REQUEST, honeypot: 'http://spam.example' });
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['a throwaway inbox', 'someone@yopmail.com', 'address_not_accepted', /could not accept that email address/],
    ['a domain that does not exist', 'someone@no-such-domain.example', 'address_undeliverable', /cannot receive email/],
    ['something that is not an address', 'not-an-address', 'address_invalid', /valid work email/],
    ['no address at all', undefined, 'address_invalid', /valid work email/],
  ])('refuses %s and never calls the CRM', async (_label, email, code, message) => {
    mxFor.mockRejectedValue(dnsError('ENOTFOUND'));
    vi.spyOn(emailDns, 'resolve4').mockRejectedValue(dnsError('ENOTFOUND'));
    vi.spyOn(emailDns, 'resolve6').mockRejectedValue(dnsError('ENOTFOUND'));
    const res = await post({ ...REQUEST, email });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code, error: expect.stringMatching(message) });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('logs why it refused without writing the address down', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await post({ ...REQUEST, email: 'someone@yopmail.com' });
    const line = warn.mock.calls.map((c) => c.join(' ')).find((l) => l.includes('[request-access] refused'))!;
    expect(line).toContain('address_disposable');
    expect(line).not.toContain('yopmail');
  });

  describe('with Cloudflare’s person check switched on', () => {
    beforeEach(() => {
      vi.stubEnv('TURNSTILE_SITE_KEY', 'site-key');
      vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret-key');
    });

    it('passes on a request Cloudflare confirms, without the answer', async () => {
      fetchMock.mockImplementation(async (url: string) => (url.includes('turnstile') ? cloudflare({ success: true, action: 'signup' }) : OK));
      const res = await post({ ...REQUEST, turnstile: 'person-answer' });
      expect(res.status).toBe(201);
      expect(fetchMock.mock.calls[0][0]).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
      expect(JSON.parse(crmCalls()[0][1].body)).toEqual(REQUEST);
    });

    it.each([
      ['no person check at all', undefined, () => cloudflare({ success: true })],
      ['a person check Cloudflare rejects', 'bot-answer', () => cloudflare({ success: false, 'error-codes': ['invalid-input-response'] })],
      ['a person check Cloudflare says was already used', 'used-answer', () => cloudflare({ success: false, 'error-codes': ['timeout-or-duplicate'] })],
      ['a person check made for another form', 'other-answer', () => cloudflare({ success: true, action: 'login' })],
    ])('refuses a request with %s and never calls the CRM', async (_label, answer, reply) => {
      fetchMock.mockImplementation(async () => reply());
      const res = await post({ ...REQUEST, turnstile: answer });
      expect(res.status).toBe(400);
      expect(crmCalls()).toHaveLength(0);
    });

    it('refuses, rather than lets through, when Cloudflare cannot be reached', async () => {
      fetchMock.mockRejectedValue(new Error('connect ETIMEDOUT'));
      const res = await post({ ...REQUEST, turnstile: 'answer' });
      expect(res.status).toBe(400);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  it.each([
    ['the person check keys', () => {}],
    ['the ticket secret', () => {
      vi.stubEnv('LEADS_FORM_SECRET', '');
      vi.stubEnv('TURNSTILE_SITE_KEY', 'site-key');
      vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret-key');
    }],
  ])('on the live site, refuses every request when %s are missing, rather than run unchecked', async (_label, setup) => {
    vi.stubEnv('NODE_ENV', 'production');
    setup();
    const res = await post({ ...REQUEST, turnstile: 'answer' });
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
