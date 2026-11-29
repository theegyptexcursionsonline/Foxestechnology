/**
 * Every marketing page says only what a customer can rely on (29 Nov 2026; the same
 * rule the site search records got on 28 Nov). The pages behind the coming-soon screen
 * go live the day the doors open, so they are held to it now: no invented reviews, no
 * customer or booking counts, no outcome percentages, no uptime figures or service
 * levels, no security certifications, no support hours, no free trial.
 * Product properties stay (bookings taken around the clock, 0% commission).
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../..');
const dir = (d: string) => readdirSync(path.join(root, d)).filter((f) => f.endsWith('.tsx')).map((f) => path.join(d, f));
export const PAGE_FILES = [
  'app/features/FeaturesClient.tsx',
  'app/solutions/page.tsx',
  'app/showcase/page.tsx',
  'app/support/page.tsx',
  'app/contact/page.tsx',
  'app/about/page.tsx',
  'app/docs/page.tsx',
  'app/get-started/page.tsx',
  ...dir('components/operators'),
  ...dir('components/solutions'),
];

const RULES: Array<[string, RegExp]> = [
  ['an invented review', /\bquote:\s*["'`]|\brating:\s*5\b|Loved by Operators|what our customers say/i],
  ['a customer, booking or reach count', /['"`](?:500|1M|10K|150|200|50)\+['"`]|\b\d[\d,.]*[KM]?\+\s+(?:tour )?operators|Join \d|50\+ Specialists|15\+['"`]?,?\s*label:\s*['"]Years/i],
  // A figure shown as a stat ("value: '-80%'", "'98%'") or in a sentence. "0%" commission is a
  // property, not an outcome; animation offsets ('-30%') are not claims.
  ['an outcome percentage', /value:\s*['"`](?:[-+]\d+|[1-9]\d?(?:\.\d+)?)%['"`]|\bincreased by \d+%|\d+% of our|[-+]\d+% (?:cost|response|labor|labour|bookings|throughput)/i],
  ['an uptime figure or service level', /uptime|\bSLA\b/i],
  ['a security certification', /\bPCI\b|PCI-DSS|GDPR[- ]compliant|bank-level/i],
  ['support hours', /24\s?\/\s?7\s+(?:email|live chat|support|dedicated|phone)|Available 24\/7|24\/7 Support\b|business hours \(/i],
  ['a free trial', /free trial|no credit card|Free for \d+ days/i],
  // Card payments run through Stripe; no product takes Paymob, Fawry, Vodafone Cash or Instapay.
  ['a payment method we do not offer', /Paymob|Fawry|Vodafone Cash|Instapay/i],
  // Decided 29 Nov (owner: "use best decision"): no record of a signed partnership with the
  // Ministry, and no on-premise edition exists; both come off until there is one.
  ['an unbacked partnership or edition', /official (?:technology |transformation )?partner|Ministry of Tourism|on-premise installation/i],
];

describe('site search records name no payment method we do not offer', () => {
  it('lib/searchData.ts', () => {
    const text = readFileSync(path.join(root, 'lib/searchData.ts'), 'utf8');
    expect(text.match(/Paymob|Fawry|Vodafone Cash|Instapay|on-premise, cloud, or hybrid/gi) ?? []).toEqual([]);
  });
});

describe('marketing pages make no claim we cannot back', () => {
  for (const file of PAGE_FILES) {
    it(file, () => {
      const text = readFileSync(path.join(root, file), 'utf8');
      const found = RULES.flatMap(([name, re]) => {
        const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
        return [...text.matchAll(g)].map((m) => `${name}: "${m[0]}" (line ${text.slice(0, m.index).split('\n').length})`);
      });
      expect(found).toEqual([]);
    });
  }
});
