/**
 * /request-access?lang=ar is the same page in Arabic, right to left (29 Nov 2026): AI Voice sends
 * its Arabic visitors there, and they met an English-only form. What the form submits may not
 * change with the language — the team's records and the CRM read the English values — and a link
 * without ?lang=ar, or with any other value, must still be the English page.
 */
import { renderToString } from 'react-dom/server';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RequestAccessPage, { generateMetadata } from '@/app/request-access/page';
import { localeFrom } from '@/app/request-access/solutions';
import { answerFormsWith, signupPosts } from '../helpers/signup-posts';

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt, src }: { alt: string; src: string }) => <img alt={alt} src={src} />,
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

type Params = Record<string, string | string[] | undefined>;

async function renderPage(searchParams: Params) {
  return render(await RequestAccessPage({ searchParams: Promise.resolve(searchParams) }));
}

async function serverHtml(searchParams: Params) {
  return renderToString(await RequestAccessPage({ searchParams: Promise.resolve(searchParams) }));
}

const AR = {
  name: 'الاسم الكامل',
  email: 'بريد العمل',
  phone: 'الهاتف أو واتساب',
  company: 'الشركة أو العلامة',
  businessType: 'نوع النشاط',
  country: 'الدولة أو المنطقة',
  consent: /أوافق على أن تتواصل معي/,
  continue: 'متابعة',
  submit: 'إرسال الطلب',
};

/** The same answers in both languages; the select answers are the English values either way. */
const ANSWERS = {
  name: 'Sara Hassan',
  email: 'qa@example.com',
  phone: '+20 100 000 0000',
  company: 'Nile Tours',
  businessType: 'Tour operator',
  country: 'Egypt',
};

function fillArabicForm() {
  fireEvent.change(screen.getByLabelText(AR.name), { target: { value: ANSWERS.name } });
  fireEvent.change(screen.getByLabelText(AR.email), { target: { value: ANSWERS.email } });
  fireEvent.change(screen.getByLabelText(AR.phone), { target: { value: ANSWERS.phone } });
  fireEvent.click(screen.getByRole('button', { name: AR.continue }));
  fireEvent.change(screen.getByLabelText(AR.company), { target: { value: ANSWERS.company } });
  fireEvent.change(screen.getByLabelText(AR.businessType), { target: { value: ANSWERS.businessType } });
  fireEvent.change(screen.getByLabelText(AR.country), { target: { value: ANSWERS.country } });
  fireEvent.click(screen.getByRole('button', { name: AR.continue }));
  fireEvent.click(screen.getByLabelText(AR.consent));
}

function fillEnglishForm() {
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: ANSWERS.name } });
  fireEvent.change(screen.getByLabelText('Work email'), { target: { value: ANSWERS.email } });
  fireEvent.change(screen.getByLabelText('Phone / WhatsApp'), { target: { value: ANSWERS.phone } });
  fireEvent.click(screen.getByRole('button', { name: /continue/i }));
  fireEvent.change(screen.getByLabelText('Company / brand'), { target: { value: ANSWERS.company } });
  fireEvent.change(screen.getByLabelText('Business type'), { target: { value: ANSWERS.businessType } });
  fireEvent.change(screen.getByLabelText('Country / region'), { target: { value: ANSWERS.country } });
  fireEvent.click(screen.getByRole('button', { name: /continue/i }));
  fireEvent.click(screen.getByLabelText(/I agree to be contacted/));
}

describe('which language a link asks for', () => {
  it('turns Arabic on for ?lang=ar only', () => {
    expect(localeFrom('ar')).toBe('ar');
    expect(localeFrom(['ar', 'en'])).toBe('ar');
    for (const other of [undefined, '', 'AR', ' ar', 'arabic', 'fr', 'en']) {
      expect([other, localeFrom(other)]).toEqual([other, 'en']);
    }
  });
});

describe('the Arabic request-access page', () => {
  it('reads right to left, in Arabic, with the product name kept as it is', async () => {
    const { container } = await renderPage({ solution: 'voice', source: 'ai-voice', lang: 'ar' });
    const main = container.querySelector('main')!;
    expect(main).toHaveAttribute('dir', 'rtl');
    expect(main).toHaveAttribute('lang', 'ar');
    expect(main.className).toContain('font-tajawal');

    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent('طلب الوصول إلى');
    expect(heading).toHaveTextContent('AI Voice Agent');
    expect(screen.getByRole('button', { name: AR.continue })).toBeInTheDocument();
    expect(screen.getByText(/الخطوة 1 من 3 · بياناتك/)).toBeInTheDocument();
    expect(screen.getByText(/مساعد صوتي على موقعك/)).toBeInTheDocument();
    // Nothing of the English page is left behind on it.
    expect(container.textContent).not.toMatch(/Request access|Continue|Full name|Already approved/);
  });

  it('arrives from the server already in Arabic and right to left', async () => {
    const html = await serverHtml({ solution: 'booking', source: 'ai-booking', lang: 'ar' });
    expect(html).toMatch(/<main[^>]*dir="rtl"/);
    expect(html).toContain('lang="ar"');
    expect(html).toContain('الاسم الكامل');
    expect(html).toContain('AI Booking Engine');
  });

  it('names the product in the Arabic tab title, with the canonical left alone', async () => {
    const withProduct = await generateMetadata({ searchParams: Promise.resolve({ solution: 'search', lang: 'ar' }) });
    expect(withProduct.title).toBe('طلب الوصول إلى AI Search Agent');
    expect(String(withProduct.description)).toMatch(/يقرأ فريقنا كل طلب/);
    expect(withProduct.alternates?.canonical).toBe('https://foxestechnology.com/request-access');

    const plain = await generateMetadata({ searchParams: Promise.resolve({ lang: 'ar' }) });
    expect(plain.title).toBe('طلب الوصول');
  });

  it('keeps the e-mail, phone and website fields left to right inside the page', async () => {
    await renderPage({ lang: 'ar' });
    expect(screen.getByLabelText(AR.email)).toHaveAttribute('dir', 'ltr');
    expect(screen.getByLabelText(AR.phone)).toHaveAttribute('dir', 'ltr');
    expect(screen.getByLabelText(AR.name)).not.toHaveAttribute('dir');
  });

  it('shows the select lists in Arabic but keeps every value English, as the records read them', async () => {
    await renderPage({ lang: 'ar' });
    const role = screen.getByLabelText('دورك في الشركة') as HTMLSelectElement;
    expect([...role.options].map((o) => o.value)).toEqual([
      '',
      'Owner / Founder',
      'Director / GM',
      'Operations',
      'Marketing',
      'Sales / Reservations',
      'Other',
    ]);
    expect([...role.options].map((o) => o.text)).toEqual(['اختر دورك', 'مالك / مؤسس', 'مدير عام', 'العمليات', 'التسويق', 'البيع والحجوزات', 'أخرى']);

    fireEvent.change(screen.getByLabelText(AR.name), { target: { value: ANSWERS.name } });
    fireEvent.change(screen.getByLabelText(AR.email), { target: { value: ANSWERS.email } });
    fireEvent.change(screen.getByLabelText(AR.phone), { target: { value: ANSWERS.phone } });
    fireEvent.click(screen.getByRole('button', { name: AR.continue }));

    for (const [label, value, text] of [
      ['نوع النشاط', 'DMC / Destination management', 'إدارة وجهات (DMC)'],
      ['الدولة أو المنطقة', 'Saudi Arabia', 'السعودية'],
      ['حجم الفريق', 'Just me', 'أنا فقط'],
    ] as const) {
      const select = screen.getByLabelText(label) as HTMLSelectElement;
      const option = [...select.options].find((o) => o.value === value)!;
      expect(option).toBeDefined();
      expect(option.text).toBe(text);
    }
  });

  it('explains what is missing in Arabic', async () => {
    await renderPage({ lang: 'ar' });
    fireEvent.click(screen.getByRole('button', { name: AR.continue }));
    expect(screen.getByRole('alert')).toHaveTextContent('اكتب اسمك الكامل.');

    fireEvent.change(screen.getByLabelText(AR.name), { target: { value: ANSWERS.name } });
    fireEvent.change(screen.getByLabelText(AR.email), { target: { value: 'not-an-address' } });
    fireEvent.click(screen.getByRole('button', { name: AR.continue }));
    expect(screen.getByRole('alert')).toHaveTextContent('اكتب بريد عمل صحيحاً.');
  });

  it('submits exactly what the English page submits, and confirms in Arabic', async () => {
    const bodies: Record<string, unknown>[] = [];
    for (const params of [{ solution: 'voice', source: 'ai-voice', lang: 'ar' }, { solution: 'voice', source: 'ai-voice' }]) {
      const fetchMock = vi.fn(answerFormsWith(() => Promise.resolve({ ok: true, json: async () => ({ success: true }) })));
      vi.stubGlobal('fetch', fetchMock);
      const view = await renderPage(params);
      const arabic = params.lang === 'ar';
      if (arabic) fillArabicForm();
      else fillEnglishForm();
      fireEvent.click(screen.getByRole('button', { name: arabic ? AR.submit : 'Request access' }));
      await waitFor(() => expect(signupPosts(fetchMock)).toHaveLength(1));
      bodies.push(JSON.parse(signupPosts(fetchMock)[0][1].body));
      if (arabic) {
        expect(await screen.findByRole('heading', { name: 'تم استلام طلبك' })).toHaveFocus();
        expect(screen.getByText(/وسنتواصل معك على/)).toBeInTheDocument();
      }
      view.unmount();
    }

    expect(bodies[0]).toEqual(bodies[1]);
    expect(bodies[0]).toMatchObject({
      businessType: 'Tour operator',
      country: 'Egypt',
      solutions: ['voice'],
      source: 'ai-voice',
      email: ANSWERS.email,
    });
    // No field was added for the Arabic visitor: the CRM behind the endpoint reads a fixed set.
    expect(Object.keys(bodies[0])).not.toContain('locale');
    expect(Object.keys(bodies[0])).not.toContain('lang');
  });
});

describe('a link that does not ask for Arabic', () => {
  it('is the English page, unchanged, for no ?lang= and for any other value', async () => {
    const english = await serverHtml({ solution: 'voice', source: 'ai-voice' });
    for (const lang of ['fr', '', 'en', 'arabic']) {
      expect(await serverHtml({ solution: 'voice', source: 'ai-voice', lang })).toBe(english);
    }
    expect(english).not.toMatch(/dir="rtl"|font-tajawal|طلب/);
    expect(english).toContain('Request access to');

    const metadata = await generateMetadata({ searchParams: Promise.resolve({ solution: 'voice', lang: 'fr' }) });
    expect(metadata.title).toBe('Request access to AI Voice Agent');
    expect(String(metadata.description)).toBe('Request access to a Foxes solution. Every request is reviewed by our team.');
  });

  it('still shows every English label and button on the live form', async () => {
    const { container } = await renderPage({ solution: 'booking' });
    expect(container.querySelector('main')).not.toHaveAttribute('dir');
    expect(screen.getByLabelText('Full name')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
    expect(screen.getByText(/Step 1 of 3 · About you/)).toBeInTheDocument();
    expect(screen.getByText(/Already approved\?/)).toBeInTheDocument();
  });
});
