import { useState } from 'react';
import { readSignupTrap, takeSignupTicket } from '@/lib/priority-list';

export const TEAM_EMAIL = 'info@foxestechnology.com';

const SENTENCES: Record<string, string> = {
  rate_limited: 'Too many attempts. Please wait a minute and try again.',
  person_check: 'Please tick “Verify you are human” above, then press the button again.',
  verification_failed: 'We could not confirm this came from a person. Please reload the page and try again.',
  invalid_name: 'Please enter your name.',
  invalid_email: 'Please enter a valid email address.',
  missing_message: 'Please write a message.',
  invalid_cv: 'Please give a full web address for your CV, starting with https://',
  invalid_linkedin: 'Please give the full LinkedIn address, starting with https://',
};
const NOT_SENT = `Your message was not sent. Please try again, or write to ${TEAM_EMAIL}.`;

/**
 * Sends a written message to our team. The form says "sent" only after the endpoint confirms it,
 * and keeps what was typed until then.
 */
export function useMessageForm(topic: 'contact' | 'support' | 'careers') {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  const send = async (form: HTMLFormElement, fields: Record<string, string>): Promise<boolean> => {
    if (status === 'sending') return false;
    setStatus('sending');
    setError(null);
    const fail = (code: string) => {
      setStatus('idle');
      setError(SENTENCES[code] ?? NOT_SENT);
      return false;
    };
    try {
      const { needsPersonCheck, ...proof } = await takeSignupTicket(form);
      if (needsPersonCheck) return fail('person_check');
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, topic, honeypot: readSignupTrap(form), ...proof }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) return fail(response.status === 429 ? 'rate_limited' : data.error ?? '');
      setStatus('sent');
      return true;
    } catch {
      return fail('');
    }
  };
  return { status, error, send };
}
