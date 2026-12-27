/**
 * Puts the site's page records (lib/searchData.ts) into the site's own search index.
 *
 *   npm run algolia:upload              # says what it would change, changes nothing
 *   npm run algolia:upload -- --apply   # writes
 *
 * Needs NEXT_PUBLIC_ALGOLIA_APP_ID and ALGOLIA_ADMIN_API_KEY, from the environment or
 * .env.local. The account is shared with other products: this script only ever writes to
 * the index named in lib/searchIndex.ts, and stops if it finds anybody else's records there.
 * To undo, delete that index in the provider's console; nothing else reads it.
 */

import algoliasearch from 'algoliasearch';
import dotenv from 'dotenv';
import { searchableContent } from '../lib/searchData';
import { planUpload, SITE_SEARCH_INDEX, siteRecords, type IndexedRecord } from '../lib/searchIndex';

dotenv.config({ path: '.env.local', quiet: true });

const SETTINGS = {
  searchableAttributes: ['title', 'description', 'content', 'tags', 'category'],
  attributesForFaceting: ['category', 'tags'],
  highlightPreTag: '<mark>',
  highlightPostTag: '</mark>',
  attributesToSnippet: ['content:20', 'description:30'],
  snippetEllipsisText: '...',
  queryLanguages: ['en', 'ar'],
  removeStopWords: true,
  typoTolerance: true,
};

async function main() {
  const appId = process.env.NEXT_PUBLIC_ALGOLIA_APP_ID;
  const adminKey = process.env.ALGOLIA_ADMIN_API_KEY;
  if (!appId || !adminKey) throw new Error('NEXT_PUBLIC_ALGOLIA_APP_ID and ALGOLIA_ADMIN_API_KEY are needed');

  const index = algoliasearch(appId, adminKey).initIndex(SITE_SEARCH_INDEX);
  const held: IndexedRecord[] = [];
  if (await index.exists()) {
    await index.browseObjects<IndexedRecord>({
      attributesToRetrieve: ['objectID', 'source'],
      batch: (records) => { held.push(...records); },
    });
  }

  const plan = planUpload(SITE_SEARCH_INDEX, held, searchableContent);
  if (!plan.ok) throw new Error(`Nothing written: ${plan.reason}`);
  console.log(`${SITE_SEARCH_INDEX}: holds ${held.length}, ${searchableContent.length} pages to write, ${plan.removed.length} to remove`);
  if (!process.argv.includes('--apply')) {
    console.log('Nothing written. Add --apply to write.');
    return;
  }

  await index.setSettings(SETTINGS).wait();
  await index.saveObjects(siteRecords(searchableContent)).wait();
  if (plan.removed.length > 0) await index.deleteObjects(plan.removed).wait();
  const { nbHits } = await index.search('', { hitsPerPage: 0 });
  console.log(`Written. The index now holds ${nbHits} pages.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'The upload failed');
  process.exit(1);
});
