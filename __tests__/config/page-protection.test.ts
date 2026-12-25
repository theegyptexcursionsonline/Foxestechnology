import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// next.config.ts is written as a CommonJS module, so it is read the way Next reads it.
const load = () => {
  const module = { exports: {} as Record<string, unknown> };
  new Function('module', 'require', readFileSync(join(process.cwd(), 'next.config.ts'), 'utf8'))(module, createRequire(import.meta.url));
  return module.exports as { poweredByHeader?: boolean; headers: () => Promise<Array<{ source: string; headers: Array<{ key: string; value: string }> }>> };
};

describe('every page is protected the same way', () => {
  it('cannot be shown inside another website, and says nothing about how it is built', async () => {
    const config = load();
    const [rule] = await config.headers();
    const sent = Object.fromEntries(rule.headers.map(({ key, value }) => [key, value]));
    expect(rule.source).toBe('/:path*');
    expect(sent['Content-Security-Policy']).toContain("frame-ancestors 'self'");
    expect(sent['X-Frame-Options']).toBe('SAMEORIGIN');
    expect(sent['X-Content-Type-Options']).toBe('nosniff');
    expect(sent['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(config.poweredByHeader).toBe(false);
  });
});
