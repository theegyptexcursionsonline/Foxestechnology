/** Newer browser features on the home page: each is an addition, and the page is whole without it. */
import { readFileSync } from 'fs';
import path from 'path';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ComingSoonPage from '@/app/coming-soon/page';

const read = (p: string) => readFileSync(path.resolve(__dirname, '../..', p), 'utf8');

describe('newer browser features', () => {
  it('sends sections visible: their motion is only a class the stylesheet may use', () => {
    const html = renderToString(<ComingSoonPage />);
    expect(html.match(/class="fx-rise /g)).toHaveLength(6);
    for (const tag of html.match(/<[^>]*class="fx-rise [^>]*>/g) ?? []) expect(tag).not.toMatch(/style=|opacity:0/);
  });
  it('sends the headline and the sign-up form visible, not waiting for a script', () => {
    const html = renderToString(<ComingSoonPage />);
    expect(html.match(/class="fx-in /g)!.length).toBeGreaterThanOrEqual(7);
    for (const tag of html.match(/<[^>]*class="fx-in [^>]*>/g) ?? []) expect(tag).not.toMatch(/opacity:\s*0/);
  });
  it('ties motion to scrolling only where supported and wanted', () => expect(read('app/coming-soon/page.tsx')).toMatch(/@supports \(animation-timeline: view\(\)\) \{ @media \(prefers-reduced-motion: no-preference\) \{ \.fx-rise \{ animation: [^;]+; animation-timeline: view\(\);/));
  it('keeps the boxes around that motion from becoming scroll areas, which would hold it still', () => {
    // The hero too: a script or keyboard focus could otherwise scroll its headline out of place.
    const boxes = read('app/coming-soon/page.tsx').match(/<section [^>]*?className="[^"]*overflow-hidden[^"]*"/g) ?? [];
    expect(boxes).toHaveLength(4);
    for (const box of boxes) expect(box).toContain('overflow-clip');
    expect(read('app/coming-soon/page.tsx')).toContain('overflow-x-hidden overflow-x-clip');
  });
  it('changes pages softly, and not for reduced motion', () => expect(read('app/globals.css')).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*@view-transition \{ navigation: auto; \}/));
  it('fetches only the request-access page ahead, and never runs it', () => {
    const rules = JSON.parse(/<script type="speculationrules">(.*?)<\/script>/.exec(renderToString(<ComingSoonPage />))![1]);
    expect(rules).toEqual({ prefetch: [{ where: { href_matches: '/request-access*' }, eagerness: 'moderate' }] });
  });
  it('offers AVIF first and WebP second', () => expect(read('next.config.ts')).toMatch(/images: \{[^}]*?formats: \['image\/avif', 'image\/webp'\]/));
});
