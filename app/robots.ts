import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site-url';

/** /robots.txt: every page may be read; the form and lead endpoints under /api/ are not pages. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: '/api/' }, sitemap: `${SITE_URL}/sitemap.xml` };
}
