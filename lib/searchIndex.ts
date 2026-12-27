/**
 * The site's own search index.
 *
 * `foxes_technology` in the same account belongs to another product: it holds that
 * product's tours and is rewritten by its sync. The site searched it until 28 Dec 2026 and
 * would have offered visitors tours that have no page here. This index holds the pages of
 * this site and nothing else, and the upload refuses to touch any other.
 */
export const SITE_SEARCH_INDEX = 'foxes_website';

/** Every page record says it is one, so an index of anything else can be told apart. */
export const SITE_RECORD_SOURCE = 'foxes-website';

export type IndexedRecord = { objectID: string; source?: unknown };

export type UploadPlan =
  | { ok: true; removed: string[] }
  | { ok: false; reason: string };

/**
 * Whether the upload may replace what the index holds now. Only an index that is empty, or
 * holds nothing but this site's own page records, is ever written to.
 */
export function planUpload(indexName: string, held: IndexedRecord[], pages: { objectID: string }[]): UploadPlan {
  if (indexName !== SITE_SEARCH_INDEX) {
    return { ok: false, reason: `"${indexName}" is not this site's index (${SITE_SEARCH_INDEX})` };
  }
  if (pages.length === 0) return { ok: false, reason: 'there are no pages to upload' };
  const foreign = held.filter((record) => record.source !== SITE_RECORD_SOURCE);
  if (foreign.length > 0) {
    return { ok: false, reason: `the index holds ${foreign.length} record(s) that are not this site's pages` };
  }
  const uploading = new Set(pages.map(({ objectID }) => objectID));
  return { ok: true, removed: held.map(({ objectID }) => objectID).filter((id) => !uploading.has(id)) };
}

/** The records as stored, each marked as a page of this site. */
export function siteRecords<T extends { objectID: string }>(pages: T[]): (T & { source: string })[] {
  return pages.map((page) => ({ ...page, source: SITE_RECORD_SOURCE }));
}
