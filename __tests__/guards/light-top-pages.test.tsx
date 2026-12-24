/**
 * The header floats over the page with no surface of its own and writes in white, which
 * reads on a dark hero. On 24 December 2026 a walk of the built site measured the whole
 * navigation at a contrast ratio of 1.00–1.05 on the six pages that open on a white sheet
 * (/privacy-policy, /terms-of-service, /cookie-policy, /refund-policy, /search,
 * /careers/apply): the six menu links, the search button and the phone menu button were
 * invisible at 1440 and at 390 until the visitor scrolled. /careers/apply also started at
 * y=0, so its "Back to Careers" link sat under the logo.
 *
 * These tests hold the repair: every page on the list is a real page, the header takes
 * dark type and a light surface there and keeps white type everywhere else, and the page
 * that starts at the top of the document is given room for the bar.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PAGES_WITH_A_LIGHT_TOP, PAGES_NEEDING_ROOM_FOR_THE_HEADER } from '@/lib/page-top';

const ROOT = path.resolve(__dirname, '../..');
const pathname = { current: '/about' };

vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }));
vi.mock('@/components/SearchBar', () => ({ default: () => <div>search</div> }));

import Header from '@/components/Header';
import ConditionalLayout from '@/components/ConditionalLayout';

const MENU = ['Features', 'Solutions', 'Showcase', 'Pricing', 'About', 'Contact'];

beforeEach(() => {
  pathname.current = '/about';
});

describe('pages that open on a light sheet', () => {
  it('names at least the six found in the walk', () => {
    for (const route of ['/privacy-policy', '/terms-of-service', '/cookie-policy', '/refund-policy', '/search', '/careers/apply']) {
      expect(PAGES_WITH_A_LIGHT_TOP.has(route)).toBe(true);
    }
  });

  it('every route on the list is a page this site has', () => {
    for (const route of PAGES_WITH_A_LIGHT_TOP) {
      expect(fs.existsSync(path.join(ROOT, 'app', route, 'page.tsx'))).toBe(true);
    }
    for (const route of PAGES_NEEDING_ROOM_FOR_THE_HEADER) {
      expect(fs.existsSync(path.join(ROOT, 'app', route, 'page.tsx'))).toBe(true);
    }
  });

  for (const route of PAGES_WITH_A_LIGHT_TOP) {
    it(`${route}: the bar carries a light surface and dark type`, () => {
      pathname.current = route;
      render(<Header />);
      const banner = screen.getByRole('banner');
      expect(banner.className).toContain('bg-white/95');
      expect(banner.className).not.toContain('bg-transparent');

      for (const label of MENU) {
        const link = screen.getByRole('link', { name: label });
        expect(link.className).toContain('text-slate-800');
        expect(link.className).not.toContain('text-white');
        // The white type needed a shadow to survive a photograph; dark type on white must not
        // carry one, or it reads as a smudge.
        expect(link.getAttribute('style') ?? '').not.toContain('text-shadow');
      }
      for (const label of [/^search$/i, /toggle menu/i]) {
        const button = screen.getByRole('button', { name: label });
        expect(button.className).toContain('text-slate-800');
        expect(button.className).not.toContain('text-white');
      }
    });
  }

  it('a page with a dark hero keeps the white type it was designed with', () => {
    pathname.current = '/about';
    render(<Header />);
    expect(screen.getByRole('banner').className).toContain('bg-transparent');
    for (const label of MENU) {
      const link = screen.getByRole('link', { name: label });
      expect(link.className).toContain('text-white');
      expect(link.className).not.toContain('text-slate-800');
    }
  });
});

describe('room for the floating bar', () => {
  it('/careers/apply starts below the header, not under the logo', () => {
    pathname.current = '/careers/apply';
    const { container } = render(<ConditionalLayout><p>body</p></ConditionalLayout>);
    const main = container.querySelector('main');
    expect(main?.className).toContain('pt-16');
    expect(main?.className).toContain('lg:pt-20');
  });

  it('a page that brings its own top spacing is left alone', () => {
    pathname.current = '/about';
    const { container } = render(<ConditionalLayout><p>body</p></ConditionalLayout>);
    expect(container.querySelector('main')?.className ?? '').not.toContain('pt-16');
  });
});
