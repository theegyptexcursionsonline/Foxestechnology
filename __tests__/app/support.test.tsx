import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Support from '@/app/support/page';

const answer = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
let contact: () => unknown;
const fetchMock = vi.fn(async (url: string) => (url === '/api/contact' ? contact() : answer(200, { token: null })));
beforeEach(() => { fetchMock.mockClear(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => vi.unstubAllGlobals());

const write = () => {
  fireEvent.change(screen.getByLabelText('Your Name'), { target: { value: 'Test Visitor' } });
  fireEvent.change(screen.getByLabelText('Email Address'), { target: { value: 'visitor@example.test' } });
  fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Question' } });
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'My message' } });
  fireEvent.click(screen.getByRole('button', { name: /Send Message/ }));
};

describe('the support page', () => {
  it('says the message arrived only after our team has it', async () => {
    contact = () => answer(200, { ok: true });
    render(<Support />);
    write();
    expect(screen.queryByRole('status')).toBeNull();
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Your message is with our team'));
    const call = fetchMock.mock.calls.find(([url]) => url === '/api/contact') as unknown as [string, { body: string }];
    expect(JSON.parse(call[1].body)).toMatchObject({ topic: 'support', message: 'My message', subject: 'Question' });
  });

  it('says so when it did not, keeps the words, and names the address to write to', async () => {
    contact = () => answer(502, { ok: false, error: 'delivery_failed' });
    render(<Support />);
    write();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Your message was not sent'));
    expect(screen.getByRole('alert')).toHaveTextContent('info@foxestechnology.com');
    expect(screen.getByLabelText('Message')).toHaveValue('My message');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('offers only ways to reach us that work, and claims no live status it does not read', () => {
    const { container } = render(<Support />);
    expect(container.textContent).not.toMatch(/Operational|Live Chat|Video Call|100 123 4567/);
    for (const link of container.querySelectorAll('a')) expect(link.getAttribute('href')).toMatch(/^(\/|#message|mailto:|tel:)/);
  });
});
