import { NextRequest, NextResponse } from "next/server";
import { checkFormProof, isProductionSite } from "@/lib/form-guard";
import { verifyEmailAddress } from "@/lib/email-verify";
import { addressFingerprint } from "@/lib/signup-guard";

export const runtime = "nodejs";

// foxestechnology.com/request-access is the single CRM front: every Foxes SaaS
// (AI Booking / Voice / Search / Attractions / Support) funnels its "sign up"
// here, and this proxies the submission to the Foxes internal CRM, which creates
// a reviewable lead (no direct signup on any solution — approval-gated).
const CRM_URL =
  process.env.CRM_ACCESS_REQUEST_URL ||
  "https://foxes-support-portal-production.up.railway.app/api/access-request";

// Lightweight per-IP rate limit (public, unauthenticated endpoint).
const hits = new Map<string, number[]>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 15 * 60 * 1000);
  if (recent.length >= 8) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

/** What the form shows for each refusal; the page is in English. */
const REQUEST_ACCESS_REFUSALS = {
  verification_failed: "We could not confirm this request came from a person. Please reload the page and try again.",
  address_invalid: "Add a valid work email.",
  address_not_accepted: "We could not accept that email address. Please use your work email.",
  address_undeliverable: "That email address cannot receive email. Please check it for typos.",
} as const;

/** Fields the form sends for the checks here; the CRM never sees them. */
const CHECK_FIELDS = ["token", "pow", "turnstile", "honeypot"] as const;

export async function POST(request: NextRequest) {
  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  if (rateLimited(ip)) {
    return NextResponse.json({ error: "Too many requests — please try again shortly." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const raw = body as Record<string, unknown>;

  // Every refusal below happens before the CRM is called, so it records nothing and e-mails nobody.
  const refuse = (reason: string, code: keyof typeof REQUEST_ACCESS_REFUSALS) => {
    console.warn(
      "[request-access] refused",
      JSON.stringify({
        reason,
        mailbox: typeof raw.email === "string" ? addressFingerprint(raw.email) : undefined,
        agent: (request.headers.get("user-agent") ?? "").slice(0, 120),
        country: request.headers.get("x-country") ?? request.headers.get("x-nf-country") ?? undefined,
      }),
    );
    return NextResponse.json({ error: REQUEST_ACCESS_REFUSALS[code], code }, { status: 400 });
  };

  // A field no person sees; scripts that fill every field fill it too.
  if (typeof raw.honeypot === "string" && raw.honeypot.trim()) return refuse("bot_detected", "verification_failed");

  // A person sent this from our form: ticket, puzzle and Cloudflare's person check. On the live
  // site a missing key refuses too, so the form never runs unchecked.
  const proof = await checkFormProof(raw, ip, { requireAll: isProductionSite() });
  if (!proof.ok) return refuse(proof.reason, "verification_failed");

  // The address must be able to receive e-mail: a real domain with a mail server, not a throwaway inbox.
  if (typeof raw.email !== "string" || !raw.email.trim()) return refuse("address_missing", "address_invalid");
  const address = await verifyEmailAddress(raw.email);
  if (!address.ok) {
    const code = address.reason === "disposable" ? "address_not_accepted" : address.reason === "malformed" ? "address_invalid" : "address_undeliverable";
    return refuse(`address_${address.reason}`, code);
  }
  if (!address.verified) console.warn("[request-access] address not checked: domain lookup did not answer");

  const forward: Record<string, unknown> = { ...raw };
  for (const field of CHECK_FIELDS) delete forward[field];

  try {
    const res = await fetch(CRM_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(forward),
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: "Could not submit your request. Please try again." }, { status: 502 });
  }
}
