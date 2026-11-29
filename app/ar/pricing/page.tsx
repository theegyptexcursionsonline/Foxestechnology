import type { Metadata } from 'next';
import ProductsAndPlans from '@/components/pricing/ProductsAndPlans';
import RTLProvider from '@/components/operators/RTLProvider';
import { loadPublishedCatalogues } from '@/lib/product-catalogues';

// Plan figures are read from each product's own list (lib/product-catalogues), at most hourly.
export const revalidate = 3600;

const SITE_URL = 'https://foxestechnology.com';

export const metadata: Metadata = {
  title: 'المنتجات والباقات',
  description: 'كيف تحصل على باقة لكل منتج من منتجات Foxes، من محرك الحجز إلى المساعد الصوتي وأداة البحث.',
  alternates: {
    canonical: `${SITE_URL}/ar/pricing`,
    languages: { en: `${SITE_URL}/pricing`, ar: `${SITE_URL}/ar/pricing`, 'x-default': `${SITE_URL}/pricing` },
  },
  openGraph: { locale: 'ar_EG' },
};

export default async function ArabicPricingPage() {
  const catalogues = await loadPublishedCatalogues();
  return (
    <RTLProvider>
      <ProductsAndPlans locale="ar" catalogues={catalogues} />
    </RTLProvider>
  );
}
