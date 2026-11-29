import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ArrowUpRight, MessageSquareText, ExternalLink } from 'lucide-react';
import type { Locale } from '@/lib/i18n/operators';
import { REQUEST_ACCESS_LABEL } from '@/lib/contact';
import { PRODUCT_CARDS, pricingActionFor, type ProductCard } from '@/lib/product-plans';
import { formatAmount, type CataloguePlan, type Catalogues } from '@/lib/product-catalogues';

const COPY = {
  eyebrow: { en: 'Products and plans', ar: 'المنتجات والباقات' },
  title: { en: 'One plan per product, agreed with you', ar: 'باقة لكل منتج، نتفق عليها معك' },
  sub: {
    en: 'Each Foxes product is priced on its own. Below is how to get a plan for each one today.',
    ar: 'لكل منتج من Foxes تسعيره الخاص. إليك كيف تحصل على باقة لكل منتج اليوم.',
  },
  switchLang: { en: 'العربية', ar: 'English' },
  switchHref: { en: '/ar/pricing', ar: '/pricing' },
  about: { en: 'About this product', ar: 'عن هذا المنتج' },
  howTitle: { en: 'How plans work', ar: 'كيف تعمل الباقات' },
  how: {
    en: [
      {
        title: 'Priced per product',
        body: 'You take only the products you need, and each one has its own plans.',
      },
      {
        title: 'Access opens in stages',
        body: 'Every request is read by our team, who reply with the plan that fits your business.',
      },
      {
        title: 'Published where they apply',
        body: 'When a product publishes its plans, this page links straight to them.',
      },
    ],
    ar: [
      {
        title: 'تسعير لكل منتج',
        body: 'تختار المنتجات التي تحتاجها فقط، ولكل منتج باقاته الخاصة.',
      },
      {
        title: 'الانضمام على مراحل',
        body: 'يقرأ فريقنا كل طلب، ثم يرد عليك بالباقة المناسبة لنشاطك.',
      },
      {
        title: 'روابط مباشرة عند النشر',
        body: 'عندما ينشر أحد المنتجات باقاته، تجد هنا رابطاً مباشراً إليها.',
      },
    ],
  },
  questions: { en: 'Not sure which product you need?', ar: 'لست متأكداً من المنتج الذي تحتاجه؟' },
  questionsBody: {
    en: 'Tell us how you sell today and we will point you to the right one.',
    ar: 'أخبرنا كيف تبيع اليوم وسنرشدك إلى المنتج المناسب.',
  },
  contact: { en: 'Contact us', ar: 'تواصل معنا' },
  plansFrom: { en: 'From the product’s own plan list', ar: 'من قائمة باقات المنتج نفسه' },
  perMonth: { en: 'a month', ar: 'شهرياً' },
  perYear: { en: 'a year', ar: 'سنوياً' },
  once: { en: 'one-time', ar: 'دفعة واحدة' },
  agreed: { en: 'Agreed with you', ar: 'نتفق عليه معك' },
  opensNewTab: { en: '(opens in a new tab)', ar: '(يفتح في نافذة جديدة)' },
  legal: {
    en: [
      { href: '/privacy-policy', label: 'Privacy policy' },
      { href: '/terms-of-service', label: 'Terms of service' },
      { href: '/cookie-policy', label: 'Cookies' },
    ],
    ar: [
      { href: '/privacy-policy', label: 'سياسة الخصوصية' },
      { href: '/terms-of-service', label: 'شروط الخدمة' },
      { href: '/cookie-policy', label: 'الكوكيز' },
    ],
  },
  copyright: { en: '© 2026 Foxes Technology', ar: '© 2026 Foxes Technology' },
} as const;

export default function ProductsAndPlans({ locale, catalogues = {} }: { locale: Locale; catalogues?: Catalogues }) {
  const isAr = locale === 'ar';
  const Forward = isAr ? ArrowLeft : ArrowRight;

  return (
    <div className={isAr ? 'bg-white font-tajawal' : 'bg-white'} data-testid="products-and-plans">
      {/* The Arabic page brings its own bar; the English page sits inside the site header and footer. */}
      {isAr && (
        <div className="bg-slate-950">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
            <Link href="/" aria-label="Foxes Technology">
              <Image src="/logo.png" alt="Foxes Technology" width={44} height={44} className="h-10 w-10" />
            </Link>
            <div className="flex items-center gap-2">
              <Link
                href={COPY.switchHref[locale]}
                hrefLang="en"
                className="rounded-full px-3 py-2 text-sm font-semibold text-slate-200 hover:text-white"
              >
                {COPY.switchLang[locale]}
              </Link>
              <Link
                href="/request-access?source=foxestechnology"
                className="rounded-full bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700"
              >
                {REQUEST_ACCESS_LABEL[locale]}
              </Link>
            </div>
          </div>
        </div>
      )}

      <section className={`bg-slate-950 text-white ${isAr ? 'pt-8 pb-10 sm:pt-12 sm:pb-14' : 'pt-24 pb-10 sm:pt-32 sm:pb-14'}`}>
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm font-bold uppercase tracking-wider text-red-400">{COPY.eyebrow[locale]}</p>
            {!isAr && (
              <Link
                href={COPY.switchHref[locale]}
                hrefLang="ar"
                lang="ar"
                className="font-tajawal text-sm font-semibold text-slate-300 hover:text-white"
              >
                {COPY.switchLang[locale]}
              </Link>
            )}
          </div>
          <h1 className="mt-3 max-w-3xl font-poppins text-3xl font-extrabold leading-tight sm:text-5xl">
            {COPY.title[locale]}
          </h1>
          <p className="mt-3 max-w-2xl text-base text-slate-300 sm:mt-4 sm:text-lg">{COPY.sub[locale]}</p>
        </div>
      </section>

      <section className="bg-slate-50 py-8 sm:py-14" aria-label={COPY.eyebrow[locale]}>
        <ul className="mx-auto grid max-w-6xl gap-4 px-4 sm:grid-cols-2 sm:gap-6 sm:px-6 lg:grid-cols-3">
          {PRODUCT_CARDS.map((card) => (
            <ProductPlanCard plans={catalogues[card.key]} key={card.key} card={card} locale={locale} Forward={Forward} />
          ))}
        </ul>
      </section>

      <section className="py-10 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="font-poppins text-2xl font-bold text-slate-900 sm:text-3xl">{COPY.howTitle[locale]}</h2>
          <ol className="mt-6 grid gap-6 sm:grid-cols-3">
            {COPY.how[locale].map((step, i) => (
              <li key={step.title} className="rounded-2xl border border-slate-200 p-5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-red-50 text-sm font-bold text-red-700">
                  {i + 1}
                </span>
                <h3 className="mt-3 font-bold text-slate-900">{step.title}</h3>
                <p className="mt-1 text-slate-600">{step.body}</p>
              </li>
            ))}
          </ol>

          <div className="mt-10 flex flex-col items-start gap-4 rounded-2xl bg-slate-900 p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div className="flex items-start gap-3">
              <MessageSquareText className="mt-1 h-6 w-6 shrink-0 text-red-400" aria-hidden />
              <div>
                <p className="text-lg font-bold">{COPY.questions[locale]}</p>
                <p className="text-slate-300">{COPY.questionsBody[locale]}</p>
              </div>
            </div>
            <Link
              href="/contact"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-3 font-bold text-slate-900 hover:bg-slate-100"
            >
              {COPY.contact[locale]}
              <Forward className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      {isAr && (
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p>{COPY.copyright[locale]}</p>
            <nav className="flex flex-wrap gap-4">
              {COPY.legal[locale].map((item) => (
                <Link key={item.href} href={item.href} className="hover:text-slate-900">
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </footer>
      )}
    </div>
  );
}

function ProductPlanCard({
  card,
  locale,
  Forward,
  plans,
}: {
  card: ProductCard;
  locale: Locale;
  Forward: typeof ArrowRight;
  /** Read from the product's own published list; absent unless the portal lists published plans. */
  plans?: CataloguePlan[];
}) {
  const action = pricingActionFor(card.key, locale);
  const byRequest = action.mode === 'by-request';

  return (
    <li
      className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      data-product={card.key}
      data-pricing-mode={action.mode}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-poppins text-xl font-bold text-slate-900" lang="en" dir="ltr">
          {card.name}
        </h2>
        <span
          className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
            byRequest ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'
          }`}
        >
          {action.status}
        </span>
      </div>
      <p className="mt-2 text-slate-600">{card.blurb[locale]}</p>
      {plans && plans.length > 0 && !byRequest && (
        <div className="mt-4 border-t border-slate-100 pt-4" data-testid={`catalogue-${card.key}`}>
          <ul className="space-y-1.5">
            {plans.map((plan) => (
              <li key={plan.id} className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <span className="font-semibold text-slate-900" lang="en" dir="ltr">{plan.name}</span>
                <span className="text-slate-700">
                  {[
                    plan.month && `${formatAmount(plan.month, locale)} ${COPY.perMonth[locale]}`,
                    plan.year && `${formatAmount(plan.year, locale)} ${COPY.perYear[locale]}`,
                    plan.once && `${formatAmount(plan.once, locale)} ${COPY.once[locale]}`,
                  ]
                    .filter(Boolean)
                    .join(' · ') || COPY.agreed[locale]}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-500">{COPY.plansFrom[locale]}</p>
        </div>
      )}
      <p className="mt-4 border-t border-slate-100 pt-4 text-sm text-slate-700">{action.note}</p>
      <div className="mt-auto flex flex-col gap-3 pt-5">
        {action.external ? (
          <a
            href={action.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 font-bold text-white hover:bg-slate-800"
          >
            {action.label}
            <ExternalLink className="h-4 w-4" aria-hidden />
            <span className="sr-only">{COPY.opensNewTab[locale]}</span>
          </a>
        ) : (
          <Link
            href={action.href}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 font-bold text-white hover:bg-red-700"
          >
            {action.label}
            <Forward className="h-4 w-4" aria-hidden />
          </Link>
        )}
        {card.about && (
          <Link
            href={card.about[locale]}
            className="inline-flex items-center justify-center gap-1 text-sm font-semibold text-slate-700 hover:text-slate-900"
          >
            {COPY.about[locale]}
            <ArrowUpRight className={`h-4 w-4 ${locale === 'ar' ? '-scale-x-100' : ''}`} aria-hidden />
          </Link>
        )}
      </div>
    </li>
  );
}
