/**
 * Browser side of the sign-up checks: solving the ticket's small puzzle, and showing Cloudflare's
 * person check when the site has it switched on. Neither runs until a visitor touches a sign-up
 * form, so a visitor who only reads the page loads nothing extra.
 */
export type ProofOfWork = { algorithm: 'SHA-256'; salt: string; challenge: string; max: number };

const BATCH = 1_000;

function toHex(buffer: ArrayBuffer): string {
  let out = '';
  for (const byte of new Uint8Array(buffer)) out += byte.toString(16).padStart(2, '0');
  return out;
}

/** Finds n with SHA-256(salt + n) = challenge, or null when there is none or the browser cannot hash. */
export async function solveProofOfWork(pow: ProofOfWork): Promise<number | null> {
  const subtle = typeof crypto !== 'undefined' ? crypto.subtle : undefined;
  if (!subtle || pow.algorithm !== 'SHA-256') return null;
  const encoder = new TextEncoder();
  for (let start = 0; start <= pow.max; start += BATCH) {
    const end = Math.min(start + BATCH - 1, pow.max);
    const numbers = Array.from({ length: end - start + 1 }, (_, i) => start + i);
    const hashes = await Promise.all(numbers.map((n) => subtle.digest('SHA-256', encoder.encode(`${pow.salt}${n}`))));
    const found = hashes.findIndex((h) => toHex(h) === pow.challenge);
    if (found >= 0) return numbers[found];
  }
  return null;
}

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<TurnstileApi | null> | null = null;

function loadTurnstile(): Promise<TurnstileApi | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) {
    loading = new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = SCRIPT;
      script.async = true;
      script.onload = () => resolve(window.turnstile ?? null);
      script.onerror = () => {
        loading = null;
        resolve(null);
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}

type Widget = { id: string; answer: string | null; waiters: ((answer: string | null) => void)[] };
const widgets = new WeakMap<HTMLFormElement, Promise<Widget | null>>();

/** Shows the person check inside the form's `[data-signup-check]` box (once per form). */
export function showPersonCheck(form: HTMLFormElement, siteKey: string): void {
  if (widgets.has(form)) return;
  const box = form.querySelector<HTMLElement>('[data-signup-check]');
  if (!box) return;
  widgets.set(
    form,
    loadTurnstile().then((api) => {
      if (!api) return null;
      const widget: Widget = { id: '', answer: null, waiters: [] };
      const settle = (answer: string | null) => {
        widget.answer = answer;
        if (answer) widget.waiters.splice(0).forEach((w) => w(answer));
      };
      // Cloudflare picks the box's language from the browser; an Arabic page asks for Arabic.
      const pageLang = form.closest('[lang]')?.getAttribute('lang') ?? '';
      widget.id = api.render(box, {
        sitekey: siteKey,
        action: 'signup',
        language: pageLang.toLowerCase().startsWith('ar') ? 'ar' : 'auto',
        appearance: 'interaction-only',
        callback: (answer: string) => settle(answer),
        'expired-callback': () => settle(null),
        'error-callback': () => settle(null),
      });
      return widget;
    }),
  );
}

/**
 * The person check's answer for this form, waiting up to `timeoutMs` for the usual invisible
 * check to finish. When Cloudflare wants the visitor to tick its box, this returns null and the
 * form asks them to; the widget keeps the tick for their next press. Reset after each use.
 */
export async function takePersonCheck(form: HTMLFormElement | null, timeoutMs = 6_000): Promise<string | null> {
  if (!form) return null;
  const widget = await widgets.get(form);
  if (!widget) return null;
  const answer =
    widget.answer ??
    (await new Promise<string | null>((resolve) => {
      const timer = setTimeout(() => resolve(null), timeoutMs);
      widget.waiters.push((a) => {
        clearTimeout(timer);
        resolve(a);
      });
    }));
  widget.answer = null;
  window.turnstile?.reset(widget.id);
  return answer;
}
