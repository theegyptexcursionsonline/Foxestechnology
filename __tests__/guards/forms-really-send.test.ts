/**
 * A form that says "sent" has sent something.
 *
 * Found 26 Dec 2026 on the contact page, the support page and job applications: a timer, then
 * "Message Sent!", and nothing left the browser.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../..');
const files = ['app', 'components'].flatMap((dir) =>
  (fs.readdirSync(path.join(ROOT, dir), { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx')).map((f) => path.join(dir, f)));
const source = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');

describe('forms and links', () => {
  it('no page stands a timer in for an answer', () => {
    expect(files.filter((file) => /await new Promise\([^)]*\)?\s*=>\s*setTimeout|Simulate API/i.test(source(file)))).toEqual([]);
  });

  it('every form hands its answers to something that sends or searches', () => {
    const forms = files.filter((file) => /<form\b/.test(source(file)));
    expect(forms.length).toBeGreaterThan(5);
    const idle = forms.filter((file) => !/fetch\(|useMessageForm\(|joinPriorityList|joinNewsletter|router\.push|onSubmit=\{onSubmit\}|onSubmit\(/.test(source(file)));
    expect(idle).toEqual([]);
  });

  it('no link goes nowhere', () => {
    expect(files.filter((file) => /(?:href|link)[=:]\s*["'{]?\s*["']#["']/.test(source(file)))).toEqual([]);
  });
});
