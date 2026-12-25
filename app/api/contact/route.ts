import { NextRequest, NextResponse } from 'next/server';
import { checkFormProof, isProductionSite } from '@/lib/form-guard';
import { cleanLine, escapeHtml, sendLeadMail } from '@/lib/lead-delivery';

export const runtime = 'nodejs';

/**
 * Written messages: the contact page, the support page and job applications.
 *
 * All three used to wait a moment, say "Message Sent!" and throw the message away. A visitor is
 * told "sent" only when the notice to our team was accepted; anything else is an error that names
 * the address to write to instead. The same person checks as the other forms run first.
 */
const TOPICS = { contact: 'Website message', support: 'Support message', careers: 'Job application' } as const;
type Topic = keyof typeof TOPICS;

const LIMIT = 5;
const WINDOW_MS = 60 * 1000;
const recent = new Map<string, number[]>();

function tooMany(ip: string): boolean {
  const now = Date.now();
  for (const [key, times] of recent) if (times.every((t) => now - t >= WINDOW_MS)) recent.delete(key);
  const times = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (times.length >= LIMIT) return true;
  recent.set(ip, [...times, now]);
  return false;
}

const MAX_MESSAGE = 5000;
/** A message keeps its line breaks and loses every other control character. */
function cleanMessage(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n?/g, '\n').split('\n').map((line) => cleanLine(line, MAX_MESSAGE)).join('\n').trim().slice(0, MAX_MESSAGE);
}

interface Message {
  topic: Topic;
  name: string;
  email: string;
  message: string;
  details: Array<[label: string, value: string]>;
}

const EMAIL = /^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]+$/;

function webAddress(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function read(body: unknown): { ok: true; data: Message } | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'invalid_payload' };
  const b = body as Record<string, unknown>;
  if (typeof b.honeypot === 'string' && b.honeypot.trim()) return { ok: false, error: 'bot_detected' };
  if (typeof b.topic !== 'string' || !Object.hasOwn(TOPICS, b.topic)) return { ok: false, error: 'invalid_topic' };
  const topic = b.topic as Topic;

  const name = cleanLine(b.name, 160);
  const email = cleanLine(b.email, 300);
  const message = cleanMessage(b.message);
  if (name.length < 2) return { ok: false, error: 'invalid_name' };
  if (email.length > 254 || !EMAIL.test(email)) return { ok: false, error: 'invalid_email' };
  if (topic !== 'careers' && message.length < 2) return { ok: false, error: 'missing_message' };

  const details: Message['details'] = [];
  for (const [field, label] of [['phone', 'Phone'], ['company', 'Company'], ['subject', 'Subject'], ['position', 'Position']] as const) {
    const value = cleanLine(b[field], 200);
    if (value) details.push([label, value]);
  }
  for (const [field, label] of [['cv', 'CV'], ['linkedin', 'LinkedIn']] as const) {
    const value = cleanLine(b[field], 500);
    if (!value) {
      if (topic === 'careers' && field === 'cv') return { ok: false, error: 'invalid_cv' };
      continue;
    }
    const address = webAddress(value);
    if (!address) return { ok: false, error: `invalid_${field}` };
    details.push([label, address]);
  }
  return { ok: true, data: { topic, name, email, message, details } };
}

export async function POST(req: NextRequest) {
  const ip = (req.headers.get('x-forwarded-for')?.split(',')[0] ?? req.headers.get('x-real-ip') ?? 'unknown').trim();
  if (tooMany(ip)) return NextResponse.json({ ok: false, error: 'rate_limited' }, { status: 429 });

  const body: unknown = await req.json().catch(() => null);
  const result = read(body);
  if (!result.ok) return NextResponse.json({ ok: false, error: result.error }, { status: 400 });

  const proof = await checkFormProof(body as Record<string, unknown>, ip, { requireAll: isProductionSite() });
  if (!proof.ok) {
    // Why, without who wrote or what they said.
    console.warn('[contact] refused', JSON.stringify({ reason: proof.reason, topic: result.data.topic }));
    return NextResponse.json({ ok: false, error: 'verification_failed' }, { status: 400 });
  }

  const { topic, name, email, message, details } = result.data;
  const lines: Message['details'] = [['Name', name], ['E-mail', email], ...details];
  const mail = await sendLeadMail({
    fromName: 'Foxes Website',
    subject: `${TOPICS[topic]} · ${name}`,
    text: [`${TOPICS[topic]} from foxestechnology.com`, '', ...lines.map(([label, value]) => `${label}: ${value}`), '', message || '(no message)'].join('\n'),
    html: `<div style="font-family: system-ui, sans-serif; max-width: 600px;"><h2>${TOPICS[topic]}</h2>${lines
      .map(([label, value]) => `<p style="margin: 4px 0;"><strong>${label}:</strong> ${escapeHtml(value)}</p>`)
      .join('')}<p style="white-space: pre-wrap; margin-top: 16px;">${escapeHtml(message || '(no message)')}</p></div>`,
    replyTo: email,
    tag: `website-${topic}`,
  });
  if (!mail.sent) {
    console.error('[contact] not delivered', JSON.stringify({ topic, reason: mail.reason }));
    return NextResponse.json({ ok: false, error: 'delivery_failed' }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
