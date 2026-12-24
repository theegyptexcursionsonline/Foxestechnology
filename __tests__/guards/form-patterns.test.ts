/**
 * A `pattern` attribute the browser cannot compile does not simply fail open: Chrome throws
 * a SyntaxError out of `checkValidity()`, so the browser's own check on that field never
 * runs and the error lands in the visitor's console. On 24 December 2026 a walk found
 * exactly that on every operator and solution landing page, English and Arabic, at 1440 and
 * at 390 — the WhatsApp number on the lead form carried `[+\d\s\-()]{7,25}`, whose
 * unescaped brackets are not legal inside a character class once the expression is compiled
 * with the `v` flag, which is what browsers now use for `pattern`.
 *
 * Every `pattern` in this repository must compile under both `u` and `v`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../..');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(rel));
    else if (/\.tsx?$/.test(entry.name)) out.push(rel);
  }
  return out;
}

/** Every `pattern="…"` written in JSX, with the file it came from. */
function patternAttributes(): Array<{ file: string; pattern: string }> {
  const found: Array<{ file: string; pattern: string }> = [];
  for (const file of [...sourceFiles('app'), ...sourceFiles('components')]) {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const match of source.matchAll(/\bpattern=(?:"([^"]+)"|\{`([^`]+)`\}|\{'([^']+)'\})/g)) {
      found.push({ file, pattern: match[1] ?? match[2] ?? match[3] });
    }
  }
  return found;
}

describe('every pattern attribute is a regular expression a browser can compile', () => {
  const patterns = patternAttributes();

  it('finds the patterns, so the check is not silently empty', () => {
    expect(patterns.length).toBeGreaterThan(0);
  });

  for (const flag of ['u', 'v'] as const) {
    it(`compiles under the ${flag} flag`, () => {
      const broken = patterns.filter(({ pattern }) => {
        try {
          // The browser anchors the whole value, exactly as below.
          new RegExp(`^(?:${pattern})$`, flag);
          return false;
        } catch {
          return true;
        }
      });
      expect(broken).toEqual([]);
    });
  }

  it('the check itself refuses the expression that was live', () => {
    expect(() => new RegExp('^(?:[+\\d\\s\\-()]{7,25})$', 'v')).toThrow();
    expect(() => new RegExp('^(?:[+\\d\\s\\-\\(\\)]{7,25})$', 'v')).not.toThrow();
  });

  it('the repaired pattern still accepts and refuses the numbers it is there for', () => {
    const live = patterns.find((p) => p.file.endsWith('LeadForm.tsx'));
    expect(live).toBeDefined();
    const re = new RegExp(`^(?:${live!.pattern})$`, 'v');
    for (const ok of ['+20 100 000 0000', '+971 (50) 123-4567', '0100000000']) expect(re.test(ok)).toBe(true);
    for (const bad of ['12345', 'not a number', '']) expect(re.test(bad)).toBe(false);
  });
});
