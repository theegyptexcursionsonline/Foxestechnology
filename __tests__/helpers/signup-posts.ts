import type { Mock } from 'vitest';

/** The sign-up requests a form made, leaving out the request for its form ticket. */
export function signupPosts(fetchMock: Mock): [string, { method?: string; body: string }][] {
  return fetchMock.mock.calls.filter(([url]) => url !== '/api/leads/form-token') as [string, { method?: string; body: string }][];
}
