import type { Mock } from 'vitest';

/** The sign-up requests a form made, leaving out the request for its form ticket. */
export function signupPosts(fetchMock: Mock): [string, { method?: string; body: string }][] {
  return fetchMock.mock.calls.filter(([url]) => url !== '/api/leads/form-token') as [string, { method?: string; body: string }][];
}

/** A form ticket answer with no ticket in it, as when the site holds no signing secret. */
export const NO_TICKET = { ok: true, status: 200, json: async () => ({ token: null, pow: null, turnstileSiteKey: null }) };

/** A fetch fake that answers the form-ticket request at once and every other request with `answer`. */
export function answerFormsWith(answer: () => unknown) {
  return (url: unknown) => (url === '/api/leads/form-token' ? Promise.resolve(NO_TICKET) : answer());
}
