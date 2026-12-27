import type { MetadataRoute } from 'next';
import { listedPages } from '@/lib/public-pages';
import { SITE_URL } from '@/lib/site-url';

/** /sitemap.xml: the pages open today, English and Arabic as separate addresses. */
export default function sitemap(): MetadataRoute.Sitemap {
  return listedPages(process.env.NEXT_PUBLIC_SHOW_COMING_SOON === 'true').flatMap(({ path, arabic }) => {
    const en = path === '/' ? SITE_URL : `${SITE_URL}${path}`;
    if (!arabic) return [{ url: en }];
    const ar = `${SITE_URL}/ar${path}`;
    const alternates = { languages: { en, ar, 'x-default': en } };
    return [{ url: en, alternates }, { url: ar, alternates }];
  });
}
