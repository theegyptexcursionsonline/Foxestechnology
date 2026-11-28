/**
 * "Ask for a demo" and request access, in the browser: each form fetches a ticket when the visitor
 * first touches it, waits for Cloudflare's person check, and sends both with the request. When
 * Cloudflare wants a tick, the form asks for it in the page's language and sends nothing.
 * The site and Cloudflare are faked; nothing is sent.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LeadForm, { PERSON_CHECK_MESSAGES } from '@/components/operators/LeadForm';
import { RequestAccessForm } from '@/app/request-access/RequestAccessForm';
import { getOperatorCopy, type Locale } from '@/lib/i18n/operators';
import { takeSignupTicket } from '@/lib/priority-list';

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt, src }: { alt: string; src: string }) => <img alt={alt} src={src} />,
}));

type Reply = { ok: boolean; status: number; body?: unknown };

/** The site: a ticket with the person check switched on, and `reply` for the form's own request. */
function fakeSite(reply: Reply = { ok: true, status: 200, body: { ok: true } }) {
  const mock = vi.fn(async (url: string) => {
    if (url === '/api/leads/form-token') {
      return { ok: true, status: 200, json: async () => ({ token: 'ticket-1', pow: null, turnstileSiteKey: 'public-key' }) };
    }
    return { ok: reply.ok, status: reply.status, json: async () => reply.body ?? {} };
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}

/** Cloudflare's widget: passes the visitor at once, or (`wantsTick`) waits for a tick that never comes. */
function fakeCloudflare({ wantsTick = false } = {}) {
  const render = vi.fn((_el: HTMLElement, options: Record<string, unknown>) => {
    if (!wantsTick) setTimeout(() => (options.callback as (a: string) => void)('person-answer'), 50);
    return 'widget-1';
  });
  window.turnstile = { render, reset: vi.fn(), remove: vi.fn() };
  return render;
}

const posted = (mock: ReturnType<typeof fakeSite>, path: string) => {
  const call = mock.mock.calls.find(([url]) => url === path) as unknown as [string, { body: string }] | undefined;
  return call ? JSON.parse(call[1].body) : undefined;
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(async () => {
  delete window.turnstile;
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })));
  await takeSignupTicket();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function renderLeadForm(locale: Locale) {
  const copy = getOperatorCopy('boat-operators', locale);
  const view = render(
    <LeadForm copy={copy.leadForm} category="boat-operators" locale={locale} whatsappNumber={null} whatsappPrefilledMessage={copy.whatsapp.prefilledMessage} />,
  );
  const form = view.container.querySelector('form')!;
  fireEvent.focus(screen.getByLabelText(copy.leadForm.fields.name));
  fireEvent.change(screen.getByLabelText(copy.leadForm.fields.name), { target: { value: 'Test Operator' } });
  fireEvent.change(screen.getByLabelText(copy.leadForm.fields.business), { target: { value: 'Example Charters' } });
  fireEvent.change(screen.getByLabelText(copy.leadForm.fields.whatsapp), { target: { value: '+20 100 555 0100' } });
  fireEvent.change(screen.getByLabelText(copy.leadForm.fields.monthlyBookings), {
    target: { value: copy.leadForm.fields.monthlyBookingsOptions[0].value },
  });
  return { copy, form };
}

describe('"Ask for a demo"', () => {
  it('shows the person check box inside the form and sends the ticket and Cloudflare’s answer with the enquiry', async () => {
    const site = fakeSite();
    const widget = fakeCloudflare();
    const { copy, form } = renderLeadForm('en');
    await waitFor(() => expect(widget).toHaveBeenCalledTimes(1));
    expect(form.contains(widget.mock.calls[0][0])).toBe(true);
    expect(widget.mock.calls[0][1]).toMatchObject({ sitekey: 'public-key', action: 'signup' });

    fireEvent.submit(form);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(await screen.findByText(copy.leadForm.successTitle)).toBeInTheDocument();
    expect(posted(site, '/api/leads')).toMatchObject({ name: 'Test Operator', token: 'ticket-1', turnstile: 'person-answer', honeypot: '' });
  });

  it.each<Locale>(['en', 'ar'])('asks the visitor to tick the box, in %s, and sends nothing until they do', async (locale) => {
    const site = fakeSite();
    fakeCloudflare({ wantsTick: true });
    const { form } = renderLeadForm(locale);
    fireEvent.submit(form);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(7_000);
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(PERSON_CHECK_MESSAGES[locale].tick);
    expect(posted(site, '/api/leads')).toBeUndefined();
  });

  it.each<Locale>(['en', 'ar'])('says, in %s, that the request could not be confirmed when the endpoint refuses the check', async (locale) => {
    fakeSite({ ok: false, status: 400, body: { ok: false, error: 'verification_failed' } });
    fakeCloudflare();
    const { copy, form } = renderLeadForm(locale);
    fireEvent.submit(form);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(PERSON_CHECK_MESSAGES[locale].failed);
    expect(screen.queryByText(copy.leadForm.successTitle)).not.toBeInTheDocument();
  });

  it('asks Cloudflare for an Arabic box on an Arabic page, and leaves the language to the browser otherwise', async () => {
    fakeSite();
    const widget = fakeCloudflare();
    renderLeadForm('ar');
    await waitFor(() => expect(widget).toHaveBeenCalledTimes(1));
    expect(widget.mock.calls[0][1]).toMatchObject({ language: 'ar' });
  });

  it('leaves the box language to the browser on an English page', async () => {
    fakeSite();
    const widget = fakeCloudflare();
    renderLeadForm('en');
    await waitFor(() => expect(widget).toHaveBeenCalledTimes(1));
    expect(widget.mock.calls[0][1]).toMatchObject({ language: 'auto' });
  });

  it('has an Arabic message for every English one', () => {
    expect(Object.keys(PERSON_CHECK_MESSAGES.ar)).toEqual(Object.keys(PERSON_CHECK_MESSAGES.en));
    for (const text of Object.values(PERSON_CHECK_MESSAGES.ar)) expect(text).toMatch(/[؀-ۿ]/);
  });
});

function fillRequestAccess() {
  fireEvent.focus(screen.getByLabelText('Full name'));
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Sara Hassan' } });
  fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'qa@example.com' } });
  fireEvent.change(screen.getByLabelText('Phone / WhatsApp'), { target: { value: '+20 100 000 0000' } });
  fireEvent.click(screen.getByRole('button', { name: /continue/i }));
  fireEvent.change(screen.getByLabelText('Company / brand'), { target: { value: 'Nile Tours' } });
  fireEvent.change(screen.getByLabelText('Business type'), { target: { value: 'Tour operator' } });
  fireEvent.change(screen.getByLabelText('Country / region'), { target: { value: 'Egypt' } });
  fireEvent.click(screen.getByRole('button', { name: /continue/i }));
  fireEvent.click(screen.getByLabelText(/I agree to be contacted/));
}

describe('request access', () => {
  it('keeps the person check box across the steps and sends the ticket, Cloudflare’s answer and an empty trap field', async () => {
    const site = fakeSite({ ok: true, status: 201, body: { ok: true } });
    const widget = fakeCloudflare();
    render(<RequestAccessForm solution="voice" source="" />);
    fillRequestAccess();
    await waitFor(() => expect(widget).toHaveBeenCalledTimes(1));
    const form = screen.getByRole('button', { name: 'Request access' }).closest('form')!;
    expect(form.contains(widget.mock.calls[0][0])).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Request access' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(await screen.findByRole('heading', { name: 'Request received' })).toBeInTheDocument();
    expect(posted(site, '/api/request-access')).toMatchObject({ email: 'qa@example.com', token: 'ticket-1', turnstile: 'person-answer', honeypot: '' });
  });

  it('asks the visitor to tick the box and sends nothing until they do', async () => {
    const site = fakeSite();
    fakeCloudflare({ wantsTick: true });
    render(<RequestAccessForm solution="booking" source="" />);
    fillRequestAccess();
    fireEvent.click(screen.getByRole('button', { name: 'Request access' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(7_000);
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(/tick “Verify you are human”/);
    expect(posted(site, '/api/request-access')).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Request access' })).toBeEnabled();
  });

  it('shows the refusal the endpoint gives for a throwaway address', async () => {
    fakeSite({ ok: false, status: 400, body: { error: 'We could not accept that email address. Please use your work email.', code: 'address_not_accepted' } });
    fakeCloudflare();
    render(<RequestAccessForm solution="search" source="" />);
    fillRequestAccess();
    fireEvent.click(screen.getByRole('button', { name: 'Request access' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not accept that email address.');
  });

  it('keeps its trap field apart from the real website field', () => {
    const { container } = render(<RequestAccessForm solution={null} source="" />);
    const trap = container.querySelector<HTMLInputElement>('input[name="company_fax"]')!;
    expect(trap).not.toBeNull();
    expect(trap.tabIndex).toBe(-1);
    expect(trap.closest('[aria-hidden="true"]')).not.toBeNull();
  });
});
