/**
 * The checks that keep scripted sign-ups out of the team inbox: the signed form ticket, the
 * dot-scattered address test, and the memory of mailboxes already told to the team.
 */
import { describe, expect, it } from 'vitest';
import {
  FORM_TOKEN_MAX_AGE_MS,
  FORM_TOKEN_MIN_AGE_MS,
  ShortMemory,
  addressFingerprint,
  canonicalAddress,
  issueFormToken,
  looksMachineMade,
  verifyFormToken,
} from '@/lib/signup-guard';

const ENV = { MAILGUN_API_KEY: 'test-key' };
const NOW = 1_800_000_000_000;

describe('form ticket', () => {
  it('is accepted once it is older than a person needs and younger than its life', () => {
    const token = issueFormToken(ENV, NOW)!;
    expect(verifyFormToken(token, ENV, NOW + FORM_TOKEN_MIN_AGE_MS)).toMatchObject({ ok: true, enforced: true });
    expect(verifyFormToken(token, ENV, NOW + FORM_TOKEN_MAX_AGE_MS)).toMatchObject({ ok: true, enforced: true });
  });

  it.each([
    ['is missing', () => undefined, 5_000, 'token_missing'],
    ['is empty', () => '', 5_000, 'token_missing'],
    ['is not a string', () => 42, 5_000, 'token_missing'],
    ['is not a ticket', () => 'hello', 5_000, 'token_malformed'],
    ['carries characters a ticket never has', () => 'a.b.c d', 5_000, 'token_malformed'],
    ['is far too long', () => `${'a'.repeat(300)}.b.c`, 5_000, 'token_malformed'],
    ['was signed by someone else', () => issueFormToken({ MAILGUN_API_KEY: 'other-key' }, NOW), 5_000, 'token_forged'],
    ['comes back sooner than a person can type', () => issueFormToken(ENV, NOW), FORM_TOKEN_MIN_AGE_MS - 1, 'token_too_fast'],
    ['claims to be from the future', () => issueFormToken(ENV, NOW + 60_000), 0, 'token_too_fast'],
    ['has outlived its life', () => issueFormToken(ENV, NOW), FORM_TOKEN_MAX_AGE_MS + 1, 'token_expired'],
  ])('is refused when it %s', (_label, make, ageMs, reason) => {
    expect(verifyFormToken(make(), ENV, NOW + ageMs)).toEqual({ ok: false, reason });
  });

  it('is refused when its time was changed after signing', () => {
    const [, nonce, signature] = issueFormToken(ENV, NOW)!.split('.');
    const older = `${(NOW - 10_000).toString(36)}.${nonce}.${signature}`;
    expect(verifyFormToken(older, ENV, NOW)).toEqual({ ok: false, reason: 'token_forged' });
  });

  it('is different every time, so one ticket cannot be guessed from another', () => {
    expect(issueFormToken(ENV, NOW)).not.toBe(issueFormToken(ENV, NOW));
  });

  it('does not contain the secret it was signed with', () => {
    expect(issueFormToken({ MAILGUN_API_KEY: 'sekret-value-123' }, NOW)).not.toContain('sekret');
  });

  it('is not issued or asked for when the site holds no secret to sign with', () => {
    expect(issueFormToken({}, NOW)).toBeNull();
    expect(verifyFormToken(undefined, {}, NOW)).toEqual({ ok: true, enforced: false });
  });

  it('prefers the form secret when one is set', () => {
    const token = issueFormToken({ LEADS_FORM_SECRET: 'form-secret', MAILGUN_API_KEY: 'test-key' }, NOW)!;
    expect(verifyFormToken(token, ENV, NOW + 5_000)).toEqual({ ok: false, reason: 'token_forged' });
    expect(verifyFormToken(token, { LEADS_FORM_SECRET: 'form-secret' }, NOW + 5_000)).toMatchObject({ ok: true });
  });
});

describe('dot-scattered addresses', () => {
  it.each(['a.bc.defg.h.1.2@mail.example', 'j.a.n.e@mail.example'])('leaves other providers alone: %s', (email) => {
    expect(looksMachineMade(email)).toBe(false);
  });

  it.each([
    ['a.bc.defg.h.1.2', true],
    ['A.Bc.Defg.H.1.2', true],
    ['ab.cd.ef.gh.ij', true],
    ['a.b.cdef.gh', true],
    ['a.bc.defg.h.1.2+list', true],
    ['first.last', false],
    ['first.m.last', false],
    ['first.middle.last.jr', false],
    ['firstlast', false],
    ['first.last+news', false],
  ])('%s on a dot-blind provider is machine-made: %s', (local, expected) => {
    const host = ['gmail', 'com'].join('.');
    expect(looksMachineMade(`${local}@${host}`)).toBe(expected);
    expect(looksMachineMade(`${local}@${['googlemail', 'com'].join('.')}`)).toBe(expected);
  });

  it('treats every spelling of one mailbox as that mailbox', () => {
    const host = ['gmail', 'com'].join('.');
    const plain = canonicalAddress(`janedoe@${host}`);
    expect(canonicalAddress(` J.ane.Doe+lists@${host} `)).toBe(plain);
    expect(canonicalAddress(`jane.doe@${['googlemail', 'com'].join('.')}`)).toBe(plain);
    expect(canonicalAddress('Jane.Doe@Example.Test')).toBe('jane.doe@example.test');
    expect(addressFingerprint(`j.a.n.e.d.o.e@${host}`)).toBe(addressFingerprint(`janedoe@${host}`));
    expect(addressFingerprint(`janedoe@${host}`)).toMatch(/^[0-9a-f]{12}$/);
  });
});

describe('short memory', () => {
  it('remembers a key until its time is up', () => {
    const memory = new ShortMemory(1_000);
    memory.add('a', NOW);
    expect(memory.has('a', NOW + 1_000)).toBe(true);
    expect(memory.has('a', NOW + 1_001)).toBe(false);
    expect(memory.has('never', NOW)).toBe(false);
  });

  it('forgets on request and never grows past its limit', () => {
    const memory = new ShortMemory(60_000, 3);
    for (const key of ['a', 'b', 'c', 'd']) memory.add(key, NOW);
    expect(memory.has('a', NOW)).toBe(false);
    expect(['b', 'c', 'd'].every((key) => memory.has(key, NOW))).toBe(true);
    memory.delete('b');
    expect(memory.has('b', NOW)).toBe(false);
    memory.clear();
    expect(memory.has('d', NOW)).toBe(false);
  });
});
