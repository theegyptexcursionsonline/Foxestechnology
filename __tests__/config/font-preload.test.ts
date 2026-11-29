/**
 * Every page used to preload 21 font files, Arabic ones on English pages too (29 Nov 2026).
 * Only the two body/display fonts are preloaded now, each as one variable file; the rest
 * load when a page uses them. The live check counts <link rel="preload" as="font"> per page.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const layout = readFileSync(path.resolve(__dirname, '../../app/layout.tsx'), 'utf8');
const block = (fn: string) => {
  const m = layout.match(new RegExp(`= ${fn}\\(\\{([\\s\\S]*?)\\}\\);`));
  if (!m) throw new Error(`${fn} not configured in app/layout.tsx`);
  return m[1];
};

describe('font loading', () => {
  it('preloads only Inter and Manrope, each as a single variable file', () => {
    for (const fn of ['Inter', 'Manrope']) {
      expect(block(fn)).not.toMatch(/preload:\s*false/);
      expect(block(fn), `${fn} listed weights load one file per weight`).not.toMatch(/weight:/);
    }
  });

  it('never preloads Poppins or the Arabic fonts', () => {
    for (const fn of ['Poppins', 'Tajawal', 'IBM_Plex_Sans_Arabic']) expect(block(fn)).toMatch(/preload:\s*false/);
  });
});
