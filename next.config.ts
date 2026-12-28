// next.config.js

// The pages written in Arabic, after /ar. __tests__/config/language-addresses.test.ts keeps
// this list the same as the pages in app/ar.
const ARABIC_PAGES = [
  'pricing',
  'solutions/ai-voice',
  'solutions/ai-search',
  'operators/boat-operators',
  'operators/dinner-cruises',
  'operators/diving-centres',
  'operators/tour-agencies',
  'operators/water-sports',
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,

  // People type and share /ar and /en, and both answered "not found". English has no prefix
  // here, and an Arabic address leads to the English page only where no Arabic one exists.
  // Temporary, so that a page written in Arabic later is not hidden by a remembered redirect.
  async redirects() {
    return [
      { source: '/en', destination: '/', permanent: false },
      { source: '/en/:path*', destination: '/:path*', permanent: false },
      // The home page is English only, and /ar/pricing waits for the opening: this page is
      // Arabic and open today.
      { source: '/ar', destination: '/ar/solutions/ai-voice', permanent: false },
      // This form reads in Arabic by its own setting.
      { source: '/ar/request-access', destination: '/request-access?lang=ar', permanent: false },
      { source: `/ar/:path((?!(?:${ARABIC_PAGES.join('|')})/?$).+)`, destination: '/:path', permanent: false },
    ];
  },

  // No other website may show these pages inside its own: a copy in a frame could
  // collect what a visitor types into the sign-up forms.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },

  // Skip the in-build ESLint + tsc pass. Types/lint are genuinely clean and are
  // enforced separately by the QA gate (scripts/qa-gate.mjs); running the full
  // type-check again inside Netlify's memory-constrained build container OOMs it
  // ("checking validity of types" → generic exit 2). Do NOT read this as "errors
  // unchecked" — they're checked in the gate, just not duplicated in the build.
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },

 images: {
  remotePatterns: [
    {
      protocol: 'https',
      hostname: 'upload.wikimedia.org',
      pathname: '/wikipedia/en/thumb/4/41/Flag_of_India.svg/**',
    },
    {
      protocol: 'https',
      hostname: 'images.unsplash.com',
    },
    {
      protocol: 'https',
      hostname: 'plus.unsplash.com',
    },
    {
      protocol: 'https',
      hostname: 'cdn.dribbble.com',
    },
    {
      protocol: 'https',
      hostname: 'via.placeholder.com',
    },
  ],
},
};

module.exports = nextConfig;