/**
 * POST /api/leads/magnet — every e-mail-only sign-up: "Notify me" on the holding page, its
 * leaving pop-up, the "write to me" pop-up on the landing pages and the footer sign-up.
 * A sign-up counts only when it was recorded; providers are faked and nothing is sent.
 */
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/leads/magnet/route';
import { createHash } from 'node:crypto';
import { issueFormToken, proofOfWorkFor, toldMailboxes, usedTickets } from '@/lib/signup-guard';
import { clearEmailDomainCache, emailDns } from '@/lib/email-verify';

/** Name-server answers in these tests; every domain has a mail server unless a test says otherwise. */
const mxFor = vi.fn();
const dnsError = (code: string) => Object.assign(new Error(code), { code });

let ipCounter = 0;
const freshIp = () => `198.51.100.${(ipCounter += 1)}`;

const VALID = { email: 'qa@example.test', category: 'coming-soon', magnet: 'Priority list', locale: 'en', honeypot: '' };

/** A form ticket as the page would hold it: issued by this site a few seconds ago. */
const ticket = (ageMs = 5_000) => issueFormToken(process.env, Date.now() - ageMs) ?? undefined;

/** Solves a ticket's puzzle the way the browser does. */
function solve(token: string | undefined): number | undefined {
  const pow = token ? proofOfWorkFor(token) : null;
  if (!pow) return undefined;
  for (let n = 0; n <= pow.max; n += 1) {
    if (createHash('sha256').update(`${pow.salt}${n}`).digest('hex') === pow.challenge) return n;
  }
  return undefined;
}

/** A ticket and its puzzle's answer, as a form sends them. */
const proof = (ageMs = 5_000) => {
  const token = ticket(ageMs);
  return { token, pow: solve(token) };
};

/** Posts as one of our forms does, with its ticket; `raw` posts the body exactly as given. */
function post(body: unknown, ip = freshIp(), { raw = false }: { raw?: boolean } = {}) {
  const sent = raw || typeof body !== 'object' || body === null ? body : { ...proof(), ...body };
  return POST(
    new NextRequest('http://localhost/api/leads/magnet', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, 'user-agent': 'vitest' },
      body: typeof sent === 'string' ? sent : JSON.stringify(sent),
    }),
  );
}

const HOSTILE = { ...VALID, magnet: 'Priority\r\nBcc: x@evil.example <script>x</script>', source: '/a\n<script>' + 'x'.repeat(5000) };

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  usedTickets.clear();
  toldMailboxes.clear();
  clearEmailDomainCache();
  mxFor.mockReset();
  mxFor.mockResolvedValue([{ exchange: 'mx.mail.example.test', priority: 10 }]);
  vi.spyOn(emailDns, 'resolveMx').mockImplementation((domain: string) => mxFor(domain));
  vi.spyOn(emailDns, 'resolve4').mockRejectedValue(dnsError('ENODATA'));
  vi.spyOn(emailDns, 'resolve6').mockRejectedValue(dnsError('ENODATA'));
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('POST /api/leads/magnet', () => {
  it('tells our team the address and confirms', async () => {
    vi.stubEnv('MAILGUN_API_KEY', 'test-key');
    vi.stubEnv('MAILGUN_DOMAIN', 'mail.example.test');
    vi.stubEnv('LEADS_NOTIFY_TO', 'team@foxes.example.test');
    fetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => 'queued' });

    const res = await post(VALID);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.mailgun.net/v3/mail.example.test/messages');
    const sent = new URLSearchParams(init.body as string);
    expect(sent.getAll('to')).toEqual(['team@foxes.example.test']);
    expect(`${sent.get('text')} ${sent.get('html')}`).toContain('qa@example.test');
  });

  it('confirms when only the lead backend took it', async () => {
    vi.stubEnv('LEADS_BACKEND_URL', 'https://leads.example.test/in');
    fetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => '' });
    const res = await post(VALID);
    expect(res.status).toBe(200);
    expect(fetchMock.mock.calls[0][0]).toBe('https://leads.example.test/in');
  });

  it('answers with an error, not a success, when the address was not recorded', async () => {
    vi.stubEnv('MAILGUN_API_KEY', 'test-key');
    vi.stubEnv('MAILGUN_DOMAIN', 'mail.example.test');
    fetchMock.mockResolvedValue({ ok: false, status: 500, text: async () => 'down' });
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
    ['no address', { ...VALID, email: undefined }, 'missing_email'],
    ['something that is not an address', { ...VALID, email: 'not-an-email' }, 'invalid_email'],
    ['an address longer than an address can be', { ...VALID, email: `${'a'.repeat(250)}@example.test` }, 'email_too_long'],
    ['no page named', { ...VALID, category: ' ' }, 'missing_category'],
    ['a page name that is not one of ours', { ...VALID, category: 'Coming Soon <b>' }, 'invalid_category'],
    ['a filled-in trap field', { ...VALID, honeypot: 'x' }, 'bot_detected'],
    ['a body that is not an object', '42', 'invalid_payload'],
  ])('refuses %s and sends nothing', async (_label, body, error) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a body that is not JSON', async () => {
    const res = await post('nope');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: 'invalid_json' });
  });

  it('stops the seventh request from one address within a minute, and only that address', async () => {
    const ip = freshIp();
    for (let i = 0; i < 6; i += 1) expect((await post({ ...VALID, email: 'x' }, ip)).status).toBe(400);
    expect((await post(VALID, ip)).status).toBe(429);
    expect((await post({ ...VALID, email: 'x' })).status).toBe(400);
  });

  describe('scripted sign-ups', () => {
    // Addresses are assembled here so the source holds no real provider address.
    const dotBlind = (local: string) => `${local}@${['gmail', 'com'].join('.')}`;

    beforeEach(() => {
      vi.stubEnv('MAILGUN_API_KEY', 'test-key');
      vi.stubEnv('MAILGUN_DOMAIN', 'mail.example.test');
      vi.stubEnv('LEADS_NOTIFY_TO', 'team@foxes.example.test');
      fetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => 'queued' });
    });

    it.each([
      ['no form ticket (posted straight to the endpoint)', () => undefined],
      ['a made-up ticket', () => 'abc.def.ghi'],
      ['a ticket signed by someone else', () => issueFormToken({ MAILGUN_API_KEY: 'other-key' }, Date.now() - 5_000)],
      ['a ticket sent back faster than a person can type', () => ticket(200)],
      ['a ticket that has expired', () => ticket(31 * 60 * 1000)],
    ])('refuses a sign-up with %s and e-mails nobody', async (_label, token) => {
      const res = await post({ ...VALID, token: token() }, freshIp(), { raw: true });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: 'verification_failed' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('lets one ticket carry one sign-up only', async () => {
      const once = proof();
      expect((await post({ ...VALID, ...once }, freshIp(), { raw: true })).status).toBe(200);
      const again = await post({ ...VALID, email: 'second@example.test', ...once }, freshIp(), { raw: true });
      expect(again.status).toBe(400);
      expect(await again.json()).toEqual({ ok: false, error: 'verification_failed' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['no answer to the puzzle', (t: string | undefined) => ({ token: t })],
      ['a wrong answer to the puzzle', (t: string | undefined) => ({ token: t, pow: ((solve(t) ?? 0) + 1) % 150_001 })],
      ['an answer that is not a number', (t: string | undefined) => ({ token: t, pow: '12abc' })],
      ['the answer to a different ticket', (t: string | undefined) => ({ token: t, pow: solve(ticket()) })],
    ])('refuses a good ticket sent with %s', async (_label, make) => {
      const res = await post({ ...VALID, ...make(ticket()) }, freshIp(), { raw: true });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: 'verification_failed' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    describe('with the person check switched on', () => {
      beforeEach(() => {
        vi.stubEnv('TURNSTILE_SITE_KEY', 'site-key');
        vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret-key');
      });

      const cloudflare = (answer: unknown) => ({ ok: true, status: 200, json: async () => answer, text: async () => '' });

      it('takes a sign-up whose person check Cloudflare confirms, and sends Cloudflare only the secret, the answer and the visitor address', async () => {
        fetchMock.mockImplementation(async (url: string) =>
          url.includes('turnstile') ? cloudflare({ success: true, action: 'signup' }) : { ok: true, status: 200, text: async () => 'queued' },
        );
        const ip = freshIp();
        expect((await post({ ...VALID, turnstile: 'person-answer' }, ip)).status).toBe(200);
        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
        expect(Object.fromEntries(new URLSearchParams(init.body as string))).toEqual({ secret: 'secret-key', response: 'person-answer', remoteip: ip });
        expect(fetchMock).toHaveBeenCalledTimes(2);
      });

      it.each([
        ['no person check at all', undefined, () => cloudflare({ success: true })],
        ['a person check Cloudflare rejects', 'bot-answer', () => cloudflare({ success: false, 'error-codes': ['invalid-input-response'] })],
        ['a person check made for another form', 'other-answer', () => cloudflare({ success: true, action: 'login' })],
        ['Cloudflare answering with an error', 'answer', () => ({ ok: false, status: 500, json: async () => ({}) })],
      ])('refuses a sign-up with %s and e-mails nobody', async (_label, answer, reply) => {
        fetchMock.mockImplementation(async () => reply());
        const res = await post({ ...VALID, turnstile: answer });
        expect(res.status).toBe(400);
        expect(await res.json()).toEqual({ ok: false, error: 'verification_failed' });
        expect(fetchMock.mock.calls.every(([url]) => String(url).includes('turnstile'))).toBe(true);
      });

      it('refuses, rather than lets through, when Cloudflare cannot be reached', async () => {
        fetchMock.mockRejectedValue(new Error('connect ETIMEDOUT'));
        const res = await post({ ...VALID, turnstile: 'answer' });
        expect(res.status).toBe(400);
        expect(fetchMock).toHaveBeenCalledTimes(1);
      });
    });

    it('refuses the dot-scattered address the inbox kept receiving, even with a good ticket', async () => {
      const res = await post({ ...VALID, email: dotBlind('a.bc.defg.h.1.2') });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: 'address_not_accepted' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('still takes an ordinary dotted name', async () => {
      expect((await post({ ...VALID, email: dotBlind('first.m.last') })).status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('tells the team about one mailbox once, however it is spelled', async () => {
      expect((await post({ ...VALID, email: dotBlind('jane.doe') })).status).toBe(200);
      for (const spelling of ['janedoe', 'Jane.Doe', 'j.anedoe', 'jane.doe+list']) {
        const res = await post({ ...VALID, email: dotBlind(spelling) });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ ok: true });
      }
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('tells the team again when the same person joins a different list', async () => {
      expect((await post(VALID)).status).toBe(200);
      expect((await post({ ...VALID, category: 'newsletter', magnet: 'Footer newsletter' })).status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('sends one notice when the same address arrives twice at the same moment', async () => {
      const [a, b] = await Promise.all([post(VALID), post(VALID)]);
      expect([a.status, b.status]).toEqual([200, 200]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('does not count an address as told when the notice failed, so a retry is sent', async () => {
      fetchMock.mockResolvedValueOnce({ ok: false, status: 500, text: async () => 'down' });
      expect((await post(VALID)).status).toBe(502);
      expect((await post(VALID)).status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('logs why it refused without writing the address down', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await post({ ...VALID, email: dotBlind('a.bc.defg.h.1.2') });
      const line = warn.mock.calls.map((call) => call.join(' ')).join('\n');
      expect(line).toContain('machine_made_address');
      expect(line).not.toContain('a.bc.defg');
      expect(line).not.toContain('@');
    });
  });

  describe('the address must be able to receive e-mail', () => {
    beforeEach(() => {
      vi.stubEnv('MAILGUN_API_KEY', 'test-key');
      vi.stubEnv('MAILGUN_DOMAIN', 'mail.example.test');
      vi.stubEnv('LEADS_NOTIFY_TO', 'team@foxes.example.test');
      fetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => 'queued' });
    });

    it('tells the team the address was checked, and against which mail server', async () => {
      expect((await post(VALID)).status).toBe(200);
      const sent = new URLSearchParams(fetchMock.mock.calls[0][1].body as string);
      expect(sent.get('text')).toContain('Address:  Domain accepts e-mail (mail server mx.mail.example.test)');
      expect(sent.get('html')).toContain('Address check:');
      expect(mxFor).toHaveBeenCalledWith('example.test');
    });

    it.each([
      ['a domain that does not exist (a typo)', () => mxFor.mockRejectedValue(dnsError('ENOTFOUND'))],
      ['a domain that says it takes no e-mail (null MX)', () => mxFor.mockResolvedValue([{ exchange: '', priority: 0 }])],
      ['a domain with no mail server and no address', () => mxFor.mockRejectedValue(dnsError('ENODATA'))],
    ])('refuses %s, asks the visitor to check it, and e-mails nobody', async (_label, setUp) => {
      setUp();
      const res = await post(VALID);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: 'address_undeliverable' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('refuses a throwaway inbox without looking it up', async () => {
      const res = await post({ ...VALID, email: `qa@${['mailinator', 'com'].join('.')}` });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: 'address_not_accepted' });
      expect(mxFor).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('takes a domain with no MX that accepts mail at its own address', async () => {
      mxFor.mockRejectedValue(dnsError('ENODATA'));
      vi.mocked(emailDns.resolve4).mockResolvedValue(['192.0.2.10']);
      expect((await post(VALID)).status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('lets the sign-up through, marked not checked, when the name servers do not answer', async () => {
      mxFor.mockRejectedValue(dnsError('ESERVFAIL'));
      expect((await post(VALID)).status).toBe(200);
      const sent = new URLSearchParams(fetchMock.mock.calls[0][1].body as string);
      expect(sent.get('text')).toContain('Not checked: the domain lookup did not answer in time');
    });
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
