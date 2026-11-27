/**
 * What a sign-up form sends: the address, a form ticket fetched when the visitor first touched
 * the form, and the trap field's value. The endpoint refuses a sign-up without a good ticket.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ComingSoonPage from '@/app/coming-soon/page';
import Footer from '@/components/Footer';
import SignupTrap from '@/components/SignupTrap';
import {
  PRIORITY_LIST_MESSAGES,
  SIGNUP_TRAP_FIELD,
  joinPriorityList,
  prepareEmailSignup,
  readSignupTrap,
  takeSignupTicket,
} from '@/lib/priority-list';

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt, src }: { alt: string; src: string }) => <img alt={alt} src={src} />,
}));

type Reply = { ok: boolean; status: number; body?: unknown };

/** Answers the ticket request with `token` and the sign-up with `signup`. */
function fakeSite({ token = 'ticket-1' as string | null, signup = { ok: true, status: 200, body: { ok: true } } as Reply } = {}) {
  const mock = vi.fn(async (url: string) => {
    if (url === '/api/leads/form-token') return { ok: true, status: 200, json: async () => ({ token }) };
    return { ok: signup.ok, status: signup.status, json: async () => signup.body ?? {} };
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}

const signupBody = (mock: ReturnType<typeof fakeSite>) => {
  const call = mock.mock.calls.find(([url]) => url === '/api/leads/magnet') as unknown as [string, { body: string }] | undefined;
  return call ? JSON.parse(call[1].body) : undefined;
};

beforeEach(async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(async () => {
  // Use up any ticket a test left behind so the next one starts without it.
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })));
  await takeSignupTicket();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('sign-up ticket', () => {
  it('is fetched once when the visitor touches the form and sent with the address', async () => {
    const site = fakeSite();
    prepareEmailSignup();
    prepareEmailSignup();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await joinPriorityList(' qa@example.test ', '/')).toBe('ok');
    expect(site.mock.calls.filter(([url]) => url === '/api/leads/form-token')).toHaveLength(1);
    expect(signupBody(site)).toMatchObject({ email: 'qa@example.test', category: 'coming-soon', token: 'ticket-1', honeypot: '' });
  });

  it('holds a very fast send back until the ticket is old enough for the endpoint', async () => {
    const site = fakeSite();
    const sending = joinPriorityList('qa@example.test');
    await vi.advanceTimersByTimeAsync(1_900);
    expect(signupBody(site)).toBeUndefined();
    await vi.advanceTimersByTimeAsync(600);
    expect(await sending).toBe('ok');
    expect(signupBody(site)).toMatchObject({ token: 'ticket-1' });
  });

  it('fetches a new ticket when the page has been open longer than a ticket lives', async () => {
    const site = fakeSite();
    prepareEmailSignup();
    await vi.advanceTimersByTimeAsync(21 * 60 * 1000);
    const sending = joinPriorityList('qa@example.test');
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await sending).toBe('ok');
    expect(site.mock.calls.filter(([url]) => url === '/api/leads/form-token')).toHaveLength(2);
  });

  it('uses each ticket for one sign-up', async () => {
    const site = fakeSite();
    for (let i = 0; i < 2; i += 1) {
      const sending = joinPriorityList('qa@example.test');
      await vi.advanceTimersByTimeAsync(3_000);
      await sending;
    }
    expect(site.mock.calls.filter(([url]) => url === '/api/leads/form-token')).toHaveLength(2);
  });

  it('still sends the address when no ticket could be fetched, and reports the refusal as an error', async () => {
    const site = fakeSite({ token: null, signup: { ok: false, status: 400, body: { ok: false, error: 'verification_failed' } } });
    expect(await joinPriorityList('qa@example.test')).toBe('error');
    expect(signupBody(site)).toMatchObject({ email: 'qa@example.test' });
    expect(signupBody(site).token).toBeUndefined();
  });

  it('tells the visitor plainly when the address itself was not accepted', async () => {
    fakeSite({ signup: { ok: false, status: 400, body: { ok: false, error: 'address_not_accepted' } } });
    const sending = joinPriorityList('qa@example.test');
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await sending).toBe('address_not_accepted');
    expect(PRIORITY_LIST_MESSAGES.address_not_accepted).toMatch(/another one/i);
  });

  it('asks the visitor to check for typos when the address cannot receive e-mail', async () => {
    fakeSite({ signup: { ok: false, status: 400, body: { ok: false, error: 'address_undeliverable' } } });
    const sending = joinPriorityList('qa@example.test');
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await sending).toBe('address_undeliverable');
    expect(PRIORITY_LIST_MESSAGES.address_undeliverable).toMatch(/typos/i);
  });
});

describe('trap field', () => {
  it('cannot be seen, reached by keyboard or heard by a screen reader', () => {
    const { container } = render(<form><SignupTrap /></form>);
    const field = container.querySelector(`input[name="${SIGNUP_TRAP_FIELD}"]`) as HTMLInputElement;
    expect(field).not.toBeNull();
    expect(field.tabIndex).toBe(-1);
    expect(field.getAttribute('autocomplete')).toBe('off');
    expect(field.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(readSignupTrap(container.querySelector('form'))).toBe('');
    expect(readSignupTrap(null)).toBe('');
  });

  it.each([
    ['holding screen', () => <ComingSoonPage />, 'coming-soon'],
    ['footer', () => <Footer />, 'newsletter'],
  ])('is in the %s sign-up, and what a script types into it is sent for the endpoint to refuse', async (_name, element, category) => {
    const site = fakeSite();
    const { container } = render(element());
    const form = container.querySelector('form') as HTMLFormElement;
    const trap = form.querySelector(`input[name="${SIGNUP_TRAP_FIELD}"]`) as HTMLInputElement;
    expect(trap, 'the form has no trap field').not.toBeNull();

    fireEvent.focus(form.querySelector('input[type="email"]')!);
    fireEvent.change(form.querySelector('input[type="email"]')!, { target: { value: 'qa@example.test' } });
    trap.value = 'https://spam.example.test';
    await vi.advanceTimersByTimeAsync(3_000);
    fireEvent.submit(form);
    await vi.advanceTimersByTimeAsync(3_000);

    await waitFor(() => expect(signupBody(site)).toBeDefined());
    expect(signupBody(site)).toMatchObject({ email: 'qa@example.test', category, honeypot: 'https://spam.example.test', token: 'ticket-1' });
  });
});
