import type { Metadata } from 'next';
import ProductsAndPlans from '@/components/pricing/ProductsAndPlans';
import RTLProvider from '@/components/operators/RTLProvider';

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

export default function ArabicPricingPage() {
  return (
    <RTLProvider>
      <ProductsAndPlans locale="ar" />
    </RTLProvider>
  );
}
