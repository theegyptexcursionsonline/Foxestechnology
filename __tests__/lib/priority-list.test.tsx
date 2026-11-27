/**
 * What a sign-up form sends: the address, a form ticket fetched when the visitor first touched
 * the form, and the trap field's value. The endpoint refuses a sign-up without a good ticket.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ComingSoonPage from '@/app/coming-soon/page';
import Footer from '@/components/Footer';
import SignupTrap from '@/components/SignupTrap';
import { createHash } from 'node:crypto';
import { solveProofOfWork } from '@/lib/signup-proof';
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
function fakeSite({
  token = 'ticket-1' as string | null,
  signup = { ok: true, status: 200, body: { ok: true } } as Reply,
  extra = {} as Record<string, unknown>,
} = {}) {
  const mock = vi.fn(async (url: string) => {
    if (url === '/api/leads/form-token') return { ok: true, status: 200, json: async () => ({ token, ...extra }) };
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

const puzzle = (answer: number, max = 5_000) => ({
  algorithm: 'SHA-256' as const,
  salt: 'abc.def.',
  challenge: createHash('sha256').update(`abc.def.${answer}`).digest('hex'),
  max,
});

describe('puzzle', () => {
  it('is solved in the browser', async () => {
    expect(await solveProofOfWork(puzzle(4_321))).toBe(4_321);
    expect(await solveProofOfWork(puzzle(0))).toBe(0);
  });

  it('gives up, rather than loops for ever, on a puzzle with no answer', async () => {
    expect(await solveProofOfWork({ ...puzzle(10, 2_000), challenge: 'f'.repeat(64) })).toBeNull();
  });

  it('is solved while the visitor types, and its answer goes with the sign-up', async () => {
    const site = fakeSite({ extra: { pow: puzzle(1_234) } });
    prepareEmailSignup();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await joinPriorityList('qa@example.test')).toBe('ok');
    expect(signupBody(site)).toMatchObject({ token: 'ticket-1', pow: 1_234 });
  });
});

describe('person check', () => {
  afterEach(() => {
    delete window.turnstile;
  });

  it('is shown inside the form only when the site has it on, and its answer goes with the sign-up', async () => {
    const render = vi.fn((_el: HTMLElement, options: Record<string, unknown>) => {
      setTimeout(() => (options.callback as (a: string) => void)('person-answer'), 300);
      return 'widget-1';
    });
    const reset = vi.fn();
    window.turnstile = { render, reset, remove: vi.fn() };
    const site = fakeSite({ extra: { turnstileSiteKey: 'public-key' } });
    const { container } = renderForm();
    const form = container.querySelector('form') as HTMLFormElement;

    prepareEmailSignup({ currentTarget: form });
    await vi.advanceTimersByTimeAsync(3_000);
    expect(render).toHaveBeenCalledTimes(1);
    expect(form.contains(render.mock.calls[0][0])).toBe(true);
    expect(render.mock.calls[0][1]).toMatchObject({ sitekey: 'public-key', action: 'signup', appearance: 'interaction-only' });

    expect(await joinPriorityList('qa@example.test', '/', '', form)).toBe('ok');
    expect(signupBody(site)).toMatchObject({ turnstile: 'person-answer' });
    expect(reset).toHaveBeenCalledWith('widget-1');
  });

  it('when Cloudflare wants a tick, sends nothing and asks for it; the next press after the tick goes through', async () => {
    let tick: ((answer: string) => void) | null = null;
    const render = vi.fn((_el: HTMLElement, options: Record<string, unknown>) => {
      tick = options.callback as (answer: string) => void;
      return 'widget-1';
    });
    window.turnstile = { render, reset: vi.fn(), remove: vi.fn() };
    const site = fakeSite({ extra: { turnstileSiteKey: 'public-key' } });
    const form = renderForm().container.querySelector('form') as HTMLFormElement;

    const first = joinPriorityList('qa@example.test', '/', '', form);
    await vi.advanceTimersByTimeAsync(7_000);
    expect(await first).toBe('person_check');
    expect(signupBody(site)).toBeUndefined();
    expect(PRIORITY_LIST_MESSAGES.person_check).toMatch(/Verify you are human/);

    tick!('person-answer');
    const second = joinPriorityList('qa@example.test', '/', '', form);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await second).toBe('ok');
    expect(render).toHaveBeenCalledTimes(1);
    expect(signupBody(site)).toMatchObject({ turnstile: 'person-answer' });
  });

  it('is not loaded when the site has it off', async () => {
    const render = vi.fn(() => 'w');
    window.turnstile = { render, reset: vi.fn(), remove: vi.fn() };
    fakeSite();
    const form = renderForm().container.querySelector('form') as HTMLFormElement;
    prepareEmailSignup({ currentTarget: form });
    await vi.advanceTimersByTimeAsync(3_000);
    const sending = joinPriorityList('qa@example.test', '/', '', form);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await sending).toBe('ok');
    expect(render).not.toHaveBeenCalled();
  });
});

function renderForm() {
  return render(
    <form>
      <SignupTrap />
      <input type="email" />
    </form>,
  );
}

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
