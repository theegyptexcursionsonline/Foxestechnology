/**
 * A menu tapped before the page's code arrives opens when it does (#3300), and a tap or click
 * on a ready page opens the currency list instead of opening and closing it at once.
 */
import { act } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { fireEvent, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CurrencyProvider } from '@/components/operators/CurrencyContext';
import OperatorHeader from '@/components/operators/OperatorHeader';
import { EARLY_TAPS_SCRIPT } from '@/lib/earlyTaps';

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt, src }: { alt: string; src: string }) => <img alt={alt} src={src} />,
}));

const page = (
  <CurrencyProvider>
    <OperatorHeader category="boat-operators" locale="en" whatsappHref={null} ctaLabel="Start" whatsappLabel="Chat" />
  </CurrencyProvider>
);

let host: HTMLElement;
let root: Root | undefined;
const added: [string, EventListenerOrEventListenerObject][] = [];

const currencyButton = () => host.querySelector<HTMLButtonElement>('button[aria-haspopup="listbox"]')!;
const menuButton = () => host.querySelector<HTMLButtonElement>('button[aria-label="Open menu"]')!;
const list = () => host.querySelector('[role="listbox"]');
const codeArrives = () => act(async () => { root = hydrateRoot(host, page); });

beforeEach(() => {
  const add = document.addEventListener.bind(document);
  const spy = vi.spyOn(document, 'addEventListener').mockImplementation((type, fn, options) => {
    added.push([type, fn]);
    add(type, fn, options);
  });
  new Function(EARLY_TAPS_SCRIPT)();
  spy.mockRestore();
  host = document.createElement('div');
  host.innerHTML = renderToString(page);
  document.body.append(host);
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  host.remove();
  for (const [type, fn] of added.splice(0)) document.removeEventListener(type, fn, true);
  Object.assign(window, { __foxesEarlyOpen: null, __foxesMenusReady: false });
  window.localStorage.clear();
});

describe('before the page code arrives', () => {
  it('a tap on the currency button opens the list on arrival, and the choice is kept', async () => {
    currencyButton().click();
    expect(list()).toBeNull();
    await codeArrives();
    expect(list()).not.toBeNull();
    const euro = [...host.querySelectorAll<HTMLButtonElement>('[role="option"]')].find((o) => /EUR/.test(o.textContent ?? ''))!;
    act(() => euro.click());
    expect(window.localStorage.getItem('foxes:operator-currency')).toBe('EUR');
    expect(currencyButton()).toHaveTextContent('EUR');
  });

  it('a tap on the phone menu opens it on arrival; a second tap takes the first back', async () => {
    menuButton().click();
    menuButton().click();
    menuButton().click();
    await codeArrives();
    expect(host.textContent).toContain('Currency');
    expect(list()).toBeNull();
  });

  it('nothing opens when nothing was tapped, and later taps are not remembered', async () => {
    await codeArrives();
    expect(list()).toBeNull();
    act(() => currencyButton().click());
    expect((window as unknown as { __foxesEarlyOpen?: string | null }).__foxesEarlyOpen).toBeNull();
  });
});

describe('in Arabic', () => {
  it('the phone menu has no English words of its own', () => {
    const { container } = render(
      <CurrencyProvider>
        <OperatorHeader category="boat-operators" locale="ar" whatsappHref={null} ctaLabel="ابدأ" whatsappLabel="محادثة" />
      </CurrencyProvider>,
    );
    fireEvent.click(container.querySelector('button[aria-label="Open menu"]')!);
    expect(container.textContent).toContain('العملة');
    expect(container.textContent).toContain('الحالية');
    expect(container.textContent).not.toMatch(/Currency|Now/);
  });
});

describe('on a ready page', () => {
  it('a mouse click after hovering leaves the list open; the next click closes it', async () => {
    await codeArrives();
    fireEvent.pointerOver(currencyButton(), { pointerType: 'mouse' });
    expect(list()).not.toBeNull();
    act(() => currencyButton().click());
    expect(list()).not.toBeNull();
    act(() => currencyButton().click());
    expect(list()).toBeNull();
  });

  it('a finger tap opens the list and the next one closes it', async () => {
    await codeArrives();
    const tap = () => {
      fireEvent.pointerOver(currencyButton(), { pointerType: 'touch' });
      fireEvent.mouseOver(currencyButton());
      act(() => currencyButton().click());
    };
    tap();
    expect(list()).not.toBeNull();
    tap();
    expect(list()).toBeNull();
  });
});
