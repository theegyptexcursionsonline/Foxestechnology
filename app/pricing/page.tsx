import type { Metadata } from 'next';
import ProductsAndPlans from '@/components/pricing/ProductsAndPlans';
import { loadPublishedCatalogues } from '@/lib/product-catalogues';

// Plan figures are read from each product's own list (lib/product-catalogues), at most hourly.
export const revalidate = 3600;

const SITE_URL = 'https://foxestechnology.com';

export const metadata: Metadata = {
  title: 'Products and plans',
  description:
    'How to get a plan for each Foxes product: AI Booking Engine, AI Voice Agent, AI Search Agent, Attraction Network, Airport Platform and FoxesConnect.',
  alternates: {
    canonical: `${SITE_URL}/pricing`,
    languages: { en: `${SITE_URL}/pricing`, ar: `${SITE_URL}/ar/pricing`, 'x-default': `${SITE_URL}/pricing` },
  },
};

export default async function PricingPage() {
  return <ProductsAndPlans locale="en" catalogues={await loadPublishedCatalogues()} />;
}
