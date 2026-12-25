/**
 * POST /api/contact — the contact page, the support page and job applications.
 *
 * Until 26 Dec 2026 those three forms waited a moment, said "Message Sent!" and threw the message
 * away. Here the visitor is told "sent" only when the notice was accepted. The provider is faked.
 */
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/contact/route';
import { usedTickets } from '@/lib/signup-guard';
import { proof } from '../helpers/form-proof';

let n = 0;
const VALID = { topic: 'contact', name: 'Test Visitor', email: 'visitor@example.test', message: 'Hello\nSecond line', honeypot: '' };
const post = (body: unknown, { ip = `203.0.113.${(n += 1)}`, bare = false } = {}) =>
  POST(new NextRequest('http://localhost/api/contact', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body: typeof body === 'string' ? body : JSON.stringify(bare ? body : { ...proof(), ...(body as object) }),
  }));
const fetchMock = vi.fn();
const sent = () => new URLSearchParams(fetchMock.mock.calls[0][1].body);

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue({ ok: true, status: 200, text: async () => '' });
  usedTickets.clear();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('MAILGUN_API_KEY', 'test-key');
  vi.stubEnv('MAILGUN_DOMAIN', 'mail.example.test');
  vi.stubEnv('LEADS_NOTIFY_TO', 'team@example.test');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('POST /api/contact', () => {
  it.each(['contact', 'support'])('%s: passes the whole message to our team, and answers go to the visitor', async (topic) => {
    const res = await post({ ...VALID, topic, subject: 'Prices', company: 'Example Tours' });
    expect(await res.json()).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sent().get('to')).toBe('team@example.test');
    expect(sent().get('h:Reply-To')).toBe('visitor@example.test');
    expect(sent().get('text')).toContain('Hello\nSecond line');
    expect(sent().get('text')).toContain('Company: Example Tours');
  });

  it('a job application carries the position and the CV link', async () => {
    const application = { ...VALID, topic: 'careers', message: '', position: 'Product Designer', cv: 'https://docs.example.test/cv' };
    expect((await post(application)).status).toBe(200);
    expect(sent().get('text')).toContain('Position: Product Designer');
    expect(sent().get('text')).toContain('CV: https://docs.example.test/cv');
  });

  it('never says "sent" when it was not', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, text: async () => 'no' });
    expect((await post(VALID)).status).toBe(502);
    vi.stubEnv('LEADS_NOTIFY_TO', '');
    expect((await post(VALID)).status).toBe(502);
  });

  it.each([
    ['no topic', { ...VALID, topic: undefined }, 'invalid_topic'],
    ['a topic borrowed from the language', { ...VALID, topic: 'constructor' }, 'invalid_topic'],
    ['no name', { ...VALID, name: ' ' }, 'invalid_name'],
    ['two addresses in one', { ...VALID, email: 'a@example.test,b@example.test' }, 'invalid_email'],
    ['an address that is a list', { ...VALID, email: ['a@example.test'] }, 'invalid_email'],
    ['an empty message', { ...VALID, message: '\n \n' }, 'missing_message'],
    ['an application with no CV', { ...VALID, topic: 'careers' }, 'invalid_cv'],
    ['a CV link that runs a script', { ...VALID, topic: 'careers', cv: 'javascript:alert(1)' }, 'invalid_cv'],
    ['a filled trap field', { ...VALID, honeypot: 'x' }, 'bot_detected'],
  ])('refuses %s, and sends nothing', async (_name, body, error) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses what is not a form at all', async () => {
    for (const body of ['not json', '[]', 'null']) expect((await post(body, { bare: true })).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a script: no ticket, or the same ticket twice', async () => {
    expect((await post(VALID, { bare: true })).status).toBe(400);
    const once = proof();
    expect((await post({ ...VALID, ...once })).status).toBe(200);
    expect((await post({ ...VALID, ...once })).status).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('on the live site, refuses rather than run without its checks', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await post(VALID)).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a visitor cannot add recipients, headers or markup', async () => {
    await post({ ...VALID, name: 'Eve\r\nBcc: x@evil.example', message: '<img src=x onerror=alert(1)>' });
    expect(sent().getAll('to')).toEqual(['team@example.test']);
    expect(sent().get('subject')).not.toMatch(/[\r\n]/);
    expect(sent().get('html')).not.toContain('<img');
  });

  it('stops a burst from one place', async () => {
    const statuses = [];
    for (let i = 0; i < 7; i += 1) statuses.push((await post(VALID, { ip: '198.51.100.9' })).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429, 429]);
  });
});
