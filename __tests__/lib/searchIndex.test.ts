import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchableContent } from '@/lib/searchData';
import { planUpload, SITE_RECORD_SOURCE, SITE_SEARCH_INDEX, siteRecords } from '@/lib/searchIndex';

const pages = [{ objectID: 'home' }, { objectID: 'pricing' }];
const ours = (objectID: string) => ({ objectID, source: SITE_RECORD_SOURCE });

describe("the site's own search index", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("is searched whatever the host's setting says: that setting names another product's index", async () => {
    vi.stubEnv('NEXT_PUBLIC_ALGOLIA_INDEX_NAME', 'foxes_technology');
    vi.resetModules();
    const { ALGOLIA_INDEX_NAME } = await import('@/lib/algolia');
    expect(ALGOLIA_INDEX_NAME).toBe(SITE_SEARCH_INDEX);
    expect(ALGOLIA_INDEX_NAME).not.toBe('foxes_technology');
  });

  it('is filled when empty, and drops the pages that are gone', () => {
    expect(planUpload(SITE_SEARCH_INDEX, [], pages)).toEqual({ ok: true, removed: [] });
    expect(planUpload(SITE_SEARCH_INDEX, [ours('home'), ours('old-page')], pages)).toEqual({ ok: true, removed: ['old-page'] });
  });

  it("is never written to while it holds anybody else's record", () => {
    const plan = planUpload(SITE_SEARCH_INDEX, [ours('home'), { objectID: '66fb0e7a0000000000000002' }], pages);
    expect(plan).toMatchObject({ ok: false, reason: expect.stringContaining("not this site's pages") });
  });

  it.each(['foxes_technology', 'categories', ''])('refuses the index "%s"', (name) => {
    expect(planUpload(name, [], pages).ok).toBe(false);
  });

  it('refuses to empty the index', () => {
    expect(planUpload(SITE_SEARCH_INDEX, [ours('home')], []).ok).toBe(false);
  });

  it('marks every record as a page of this site, and each one has a page here', () => {
    for (const record of siteRecords(searchableContent)) {
      expect(record.source).toBe(SITE_RECORD_SOURCE);
      const path = record.url.split(/[?#]/)[0]!;
      const folder = join(process.cwd(), 'app', path);
      expect(existsSync(join(folder, 'page.tsx')), record.url).toBe(true);
    }
  });
});
