/**
 * Whether a sign-up address can receive e-mail: well formed, not a throwaway inbox, and on a
 * domain that exists and accepts mail. Name servers are stood in for; nothing leaves the machine.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearEmailDomainCache, describeEmailCheck, emailDns, verifyEmailAddress } from '@/lib/email-verify';

const dnsError = (code: string) => Object.assign(new Error(code), { code });
const mx = vi.fn();
const a4 = vi.fn();
const a6 = vi.fn();

beforeEach(() => {
  clearEmailDomainCache();
  mx.mockReset().mockResolvedValue([
    { exchange: 'backup.mail.example.test', priority: 20 },
    { exchange: 'mx.mail.example.test', priority: 5 },
  ]);
  a4.mockReset().mockRejectedValue(dnsError('ENODATA'));
  a6.mockReset().mockRejectedValue(dnsError('ENODATA'));
  vi.spyOn(emailDns, 'resolveMx').mockImplementation((d: string) => mx(d));
  vi.spyOn(emailDns, 'resolve4').mockImplementation((d: string) => a4(d));
  vi.spyOn(emailDns, 'resolve6').mockImplementation((d: string) => a6(d));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('verifyEmailAddress', () => {
  it('accepts an address whose domain publishes a mail server, naming the preferred one', async () => {
    expect(await verifyEmailAddress(' Jane.Doe@Example.Test ')).toEqual({ ok: true, verified: true, via: 'mx', host: 'mx.mail.example.test' });
    expect(mx).toHaveBeenCalledWith('example.test');
  });

  it.each([
    'no-at-sign',
    '@example.test',
    'jane@',
    'jane@localhost',
    'jane@example',
    'jane@example.123',
    'jane..doe@example.test',
    '.jane@example.test',
    'jane.@example.test',
    'jane doe@example.test',
    'jane@-example.test',
    'jane@exa_mple.test',
    `${'a'.repeat(65)}@example.test`,
    `jane@${'a'.repeat(64)}.test`,
  ])('refuses the malformed address %s without a lookup', async (email) => {
    expect(await verifyEmailAddress(email)).toEqual({ ok: false, reason: 'malformed' });
    expect(mx).not.toHaveBeenCalled();
  });

  it.each(['mailinator', 'guerrillamail', 'yopmail', '10minutemail'])('refuses a throwaway inbox at %s without a lookup', async (name) => {
    expect(await verifyEmailAddress(`qa@${name}.com`)).toEqual({ ok: false, reason: 'disposable' });
    expect(mx).not.toHaveBeenCalled();
  });

  it('refuses a domain that does not exist', async () => {
    mx.mockRejectedValue(dnsError('ENOTFOUND'));
    expect(await verifyEmailAddress('jane@exmaple-typo.test')).toEqual({ ok: false, reason: 'domain_not_found' });
  });

  it.each([
    ['an empty exchange', ''],
    ['a lone dot', '.'],
  ])('refuses a domain that publishes a null MX (%s)', async (_label, exchange) => {
    mx.mockResolvedValue([{ exchange, priority: 0 }]);
    expect(await verifyEmailAddress('jane@example.test')).toEqual({ ok: false, reason: 'no_mail_server' });
  });

  it('accepts a domain with no MX that takes mail at its own address (IPv4 or IPv6)', async () => {
    mx.mockRejectedValue(dnsError('ENODATA'));
    a6.mockResolvedValue(['2001:db8::25']);
    expect(await verifyEmailAddress('jane@example.test')).toEqual({ ok: true, verified: true, via: 'address', host: 'example.test' });
  });

  it('refuses a domain with neither a mail server nor an address', async () => {
    mx.mockRejectedValue(dnsError('ENODATA'));
    expect(await verifyEmailAddress('jane@example.test')).toEqual({ ok: false, reason: 'no_mail_server' });
  });

  it.each(['ESERVFAIL', 'ECONNREFUSED', 'EREFUSED'])('lets the address through, unverified, when the lookup fails with %s', async (failure) => {
    mx.mockRejectedValue(dnsError(failure));
    expect(await verifyEmailAddress('jane@example.test')).toEqual({ ok: true, verified: false, reason: 'lookup_failed' });
  });

  it('lets the address through, unverified, when the address lookup fails after an empty MX answer', async () => {
    mx.mockRejectedValue(dnsError('ENODATA'));
    a4.mockRejectedValue(dnsError('ETIMEOUT'));
    expect(await verifyEmailAddress('jane@example.test')).toEqual({ ok: true, verified: false, reason: 'lookup_failed' });
  });

  it('gives up on a name server that does not answer within three seconds', async () => {
    vi.useFakeTimers();
    mx.mockReturnValue(new Promise(() => {}));
    const pending = verifyEmailAddress('jane@example.test');
    await vi.advanceTimersByTimeAsync(3_001);
    expect(await pending).toEqual({ ok: true, verified: false, reason: 'lookup_failed' });
  });

  it('looks a domain up once an hour, and keeps asking while lookups fail', async () => {
    const now = 1_800_000_000_000;
    await verifyEmailAddress('one@example.test', now);
    await verifyEmailAddress('two@example.test', now + 59 * 60 * 1000);
    expect(mx).toHaveBeenCalledTimes(1);
    await verifyEmailAddress('three@example.test', now + 61 * 60 * 1000);
    expect(mx).toHaveBeenCalledTimes(2);

    mx.mockRejectedValue(dnsError('ESERVFAIL'));
    await verifyEmailAddress('a@other.test', now);
    await verifyEmailAddress('b@other.test', now);
    expect(mx).toHaveBeenCalledTimes(4);
  });
});

describe('describeEmailCheck', () => {
  it('says plainly what was and was not checked', () => {
    expect(describeEmailCheck({ ok: true, verified: true, via: 'mx', host: 'mx.example.test' })).toBe(
      'Domain accepts e-mail (mail server mx.example.test); not a throwaway inbox',
    );
    expect(describeEmailCheck({ ok: true, verified: true, via: 'address', host: 'example.test' })).toMatch(/own address/);
    expect(describeEmailCheck({ ok: true, verified: false, reason: 'lookup_failed' })).toMatch(/^Not checked/);
    expect(describeEmailCheck({ ok: false, reason: 'disposable' })).toBe('Refused (disposable)');
  });
});
