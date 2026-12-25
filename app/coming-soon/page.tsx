'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import ExitIntentModal from '@/components/ExitIntentModal';
import { joinPriorityList, prepareEmailSignup, readSignupTrap, PRIORITY_LIST_MESSAGES } from '@/lib/priority-list';
import SignupTrap from '@/components/SignupTrap';
import HomeScene from '@/components/home-scene/HomeScene';
import { useAdoptTypedValues, useScriptReady } from '@/lib/use-script-ready';
import { Playfair_Display, Inter, Space_Grotesk } from 'next/font/google';
import { ArrowRight, Check, Sparkles } from 'lucide-react';

const playfair = Playfair_Display({ subsets: ['latin'], variable: '--font-playfair' });
const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const grotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-grotesk' });

const serif = { fontFamily: 'var(--font-playfair), Georgia, serif' };
const mono = { fontFamily: 'var(--font-grotesk), ui-monospace, monospace' };
const EASE = [0.22, 1, 0.36, 1] as [number, number, number, number];

const HERO_SLIDES = ['/coming-soon/hero.png', '/coming-soon/egypt.png', '/coming-soon/uae.png', '/coming-soon/saudi.png', '/coming-soon/oman.png'];
const SLIDE_NAMES = ['The Middle East', 'Egypt', 'United Arab Emirates', 'Saudi Arabia', 'Oman'];

/** Fetch the next likely page once a visitor points at its link. Fetched only, never run ahead of time. */
const NEXT_PAGE = JSON.stringify({ prefetch: [{ where: { href_matches: '/request-access*' }, eagerness: 'moderate' }] });

const STATS = [
  { n: '24/7', l: 'on your own website' },
  { n: '2', l: 'languages for guests' },
  { n: '1', l: 'place to run the day' },
];

const FAQS = [
  { q: 'When does Foxes Technology open?', a: 'Access is opening in stages across Egypt, the GCC and the wider MENA region, and there is no public date yet. Join the priority list and we will email you when access opens.' },
  { q: 'What does it do?', a: 'It is software for tour and activity operators: a booking system with a widget for your own website, tools that answer guests’ questions on your site by voice and by search, and one place for your team to run the day.' },
  { q: 'Who is it for?', a: 'Tour and activity operators, agencies and attractions in Egypt, the GCC and the wider MENA region who want direct bookings on their own website.' },
  { q: 'How do I get access?', a: 'Access is by invitation. Request access at foxestechnology.com/request-access and our team will read your request and reply, or join the priority list and we will email you when access opens.' },
];

const CSS = `
@keyframes fxShimmer { 0% { background-position: 200% center; } 100% { background-position: -200% center; } }
@keyframes fxGrain { 0%,100% { transform: translate(0,0); } 10% { transform: translate(-4%,-4%); } 30% { transform: translate(3%,-2%); } 50% { transform: translate(-2%,4%); } 70% { transform: translate(4%,2%); } 90% { transform: translate(-3%,3%); } }
@keyframes fxAurora { 0%,100% { transform: translate(0,0) scale(1); } 50% { transform: translate(6%,-5%) scale(1.18); } }
@keyframes fxAurora2 { 0%,100% { transform: translate(0,0) scale(1.1); } 50% { transform: translate(-7%,6%) scale(1); } }
@keyframes fxPulse { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: .45; transform: scale(.7); } }
@keyframes fxBob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(7px); } }
.fx-gold { background: linear-gradient(96deg,#f8e6b0,#eaba63 38%,#c9863a 66%,#f4d79a); -webkit-background-clip: text; background-clip: text; color: transparent; }
.fx-gold-shimmer { background: linear-gradient(100deg,#b98a48 0%,#f7e6b4 18%,#eaba63 38%,#cd933f 60%,#f3d695 82%); background-size: 220% auto; -webkit-background-clip: text; background-clip: text; color: transparent; animation: fxShimmer 5.5s linear infinite; }
.fx-grain { position: fixed; inset: -50%; width: 200%; height: 200%; pointer-events: none; opacity: .05; mix-blend-mode: overlay; z-index: 70; background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>"); animation: fxGrain 7s steps(8) infinite; }
/* Sections rise as they are scrolled in. Their boxes use clip, not hidden: a hidden box is its own scroll area and would hold the motion still. Without this feature, or with reduced motion, they are simply there. */
@supports (animation-timeline: view()) { @media (prefers-reduced-motion: no-preference) { .fx-rise { animation: fxRise linear both; animation-timeline: view(); animation-range: entry 0px entry 180px; } } }
/* The hero arrives with the stylesheet, so its words and form never wait for the script. */
@media (prefers-reduced-motion: no-preference) { .fx-in { animation: fxIn .7s cubic-bezier(.22,1,.36,1) both; } }
@keyframes fxIn { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
@keyframes fxRise { from { opacity: .15; transform: translateY(30px); } to { opacity: 1; transform: none; } }
.fx-hairline { background-image: linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,.04) 28%,rgba(255,255,255,.02)); }
`;

function GoldDot() {
  return <span className="mx-2.5 inline-block size-1 rounded-full bg-amber-300/70 align-middle" />;
}

type SignupStatus = 'idle' | 'submitting' | 'success' | 'error';

function Waitlist({ email, setEmail, onSubmit, status, message }: { email: string; setEmail: (v: string) => void; onSubmit: (e: React.FormEvent) => void; status: SignupStatus; message: string }) {
  const done = status === 'success';
  const busy = status === 'submitting';
  const scriptReady = useScriptReady();
  // An address typed before the script ran (slow connection) becomes the form's own.
  const inputRef = useRef<HTMLInputElement>(null);
  useAdoptTypedValues(inputRef, (input) => {
    if (input.value) setEmail(input.value);
  });
  return (
    <div className="flex w-full max-w-md flex-col items-center gap-4">
      <form onSubmit={onSubmit} onFocus={prepareEmailSignup} onPointerDown={prepareEmailSignup} className="relative w-full">
        <SignupTrap />
        <div className="group relative rounded-[1.4rem] fx-hairline p-px transition focus-within:shadow-[0_0_0_3px_rgba(234,186,99,0.18)] sm:rounded-full">
          <div className="flex flex-col gap-2 rounded-[1.35rem] bg-[#120d09]/75 p-2 backdrop-blur-xl sm:flex-row sm:items-center sm:rounded-full sm:p-1.5">
            <input ref={inputRef} type="email" required placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} disabled={done || busy} className="min-w-0 flex-1 rounded-xl bg-transparent px-4 py-3 text-[15px] text-white placeholder-amber-100/35 outline-none sm:rounded-full sm:px-5 sm:py-2.5" />
            <button type="submit" disabled={!scriptReady || done || busy} className={`group/btn relative inline-flex w-full shrink-0 items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-amber-200 via-amber-300 to-amber-400 px-6 py-3 text-sm font-semibold tracking-wide text-[#1a1206] transition hover:brightness-105 active:scale-[0.98] sm:w-auto sm:rounded-full sm:py-2.5 ${done || busy ? 'opacity-90' : ''}`} style={mono}>
              <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/55 to-transparent transition-transform duration-700 group-hover/btn:translate-x-full" />
              {done ? (<><Check className="size-4" /> You&apos;re in</>) : busy ? (<>Sending…</>) : (<>Notify me <ArrowRight className="size-4 transition-transform group-hover/btn:translate-x-0.5" /></>)}
            </button>
          </div>
        </div>
      </form>
      <AnimatePresence mode="wait">
        {done ? (
          <motion.p key="ok" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-center text-[13px] tracking-wide text-amber-200/85" style={mono}>
            ✓ {message}
          </motion.p>
        ) : status === 'error' ? (
          <motion.p key="error" role="alert" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-center text-[13px] tracking-wide text-red-300" style={mono}>
            {message}
          </motion.p>
        ) : null}
      </AnimatePresence>
      {!done && (
        <p className="text-center text-[13px] leading-relaxed text-amber-50/55">
          Invite-only for now. Ready to talk?{' '}
          <a href="/request-access?source=foxestechnology" className="whitespace-nowrap font-semibold text-amber-100/90 underline-offset-4 transition hover:text-amber-50 hover:underline">
            Request access&nbsp;→
          </a>
        </p>
      )}
    </div>
  );
}

export default function ComingSoonPage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<SignupStatus>('idle');
  const [message, setMessage] = useState('');
  const [showExitIntent, setShowExitIntent] = useState(false);
  const [hasShownExitIntent, setHasShownExitIntent] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  // Only the first photo competes for the first paint; the others arrive before the first change.
  const [allSlides, setAllSlides] = useState(false);
  const spotRef = useRef<HTMLDivElement>(null);

  const onHeroMove = (e: React.MouseEvent<HTMLElement>) => {
    const el = spotRef.current;
    if (!el) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100;
    const y = ((e.clientY - r.top) / r.height) * 100;
    el.style.background = `radial-gradient(680px circle at ${x}% ${y}%, rgba(234,186,99,0.12), transparent 60%)`;
  };

  useEffect(() => { const show = () => setAllSlides(true); if (document.readyState === 'complete') { show(); return; } window.addEventListener('load', show, { once: true }); return () => window.removeEventListener('load', show); }, []);
  useEffect(() => { if (paused) return; const t = setInterval(() => setSlide((s) => (s + 1) % HERO_SLIDES.length), 5500); return () => clearInterval(t); }, [paused]);

  useEffect(() => {
    const onLeave = (e: MouseEvent) => { if (e.clientY <= 0 && !hasShownExitIntent && status !== 'success') { setShowExitIntent(true); setHasShownExitIntent(true); } };
    const timer = setTimeout(() => document.addEventListener('mouseleave', onLeave), 6000);
    return () => { clearTimeout(timer); document.removeEventListener('mouseleave', onLeave); };
  }, [hasShownExitIntent, status]);

  // The sign-up only counts once the lead endpoint has recorded it.
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status === 'submitting' || status === 'success') return;
    setStatus('submitting');
    const form = e.currentTarget;
    const trap = readSignupTrap(form);
    const result = await joinPriorityList(email.trim(), typeof window !== 'undefined' ? window.location.pathname : undefined, trap, form);
    setStatus(result === 'ok' ? 'success' : 'error');
    setMessage(result === 'ok' ? PRIORITY_LIST_MESSAGES.success : PRIORITY_LIST_MESSAGES[result]);
  };

  return (
    <div className={`${playfair.variable} ${inter.variable} ${grotesk.variable} relative min-h-screen overflow-x-hidden overflow-x-clip bg-[#0a0806] text-white antialiased selection:bg-amber-200/30`} style={{ fontFamily: 'var(--font-inter), system-ui, sans-serif' }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <script type="speculationrules" dangerouslySetInnerHTML={{ __html: NEXT_PAGE }} />
      <div className="fx-grain" aria-hidden />
      <ExitIntentModal isOpen={showExitIntent} onClose={() => setShowExitIntent(false)} />

      {/* ===== HERO ===== */}
      <section onMouseMove={onHeroMove} className="relative flex min-h-[100svh] items-center justify-center overflow-hidden overflow-clip px-4 py-20 sm:px-6 sm:py-24">
        {/* Ken-Burns slides */}
        <div className="absolute inset-0">
          {HERO_SLIDES.map((src, i) => (
            <motion.div key={src} className="absolute inset-0" initial={false} animate={{ opacity: slide === i ? 1 : 0, scale: slide === i ? 1.16 : 1.04 }} transition={{ opacity: { duration: 1.6, ease: 'easeInOut' }, scale: { duration: 7.5, ease: 'easeOut' } }}>
              {(i === 0 || allSlides) && <Image src={src} alt="" fill priority={i === 0} sizes="100vw" className="object-cover" />}
            </motion.div>
          ))}
        </div>
        {/* cinematic overlays */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#0a0806]/88 via-[#0a0806]/55 to-[#0a0806]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_42%,rgba(10,8,6,0.45),rgba(10,8,6,0.86)_78%)]" />
        {/* gold aurora */}
        <div className="pointer-events-none absolute -top-[18%] left-1/2 size-[60vw] max-w-[760px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(234,170,80,0.22),transparent_62%)] blur-3xl" style={{ animation: 'fxAurora 14s ease-in-out infinite' }} />
        <div className="pointer-events-none absolute bottom-[2%] right-[6%] size-[42vw] max-w-[560px] rounded-full bg-[radial-gradient(circle,rgba(201,134,58,0.18),transparent_64%)] blur-3xl" style={{ animation: 'fxAurora2 17s ease-in-out infinite' }} />
        <div ref={spotRef} className="pointer-events-none absolute inset-0 z-[5] hidden sm:block" aria-hidden />

        <div className="relative z-10 mx-auto grid w-full max-w-2xl items-center gap-x-10 lg:max-w-[1240px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.18fr)]">
          <div className="relative rounded-[1.9rem] fx-hairline p-px shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] sm:rounded-[2.4rem]">
            <div className="relative overflow-hidden rounded-[1.85rem] bg-[#0d0a07]/70 px-6 py-9 backdrop-blur-2xl sm:rounded-[2.35rem] sm:px-12 sm:py-12 lg:px-9 lg:py-10">
              <div className="pointer-events-none absolute inset-0 rounded-[inherit] bg-gradient-to-b from-white/[0.06] via-transparent to-transparent" />

              <div className="relative flex flex-col items-center text-center">
                {/* launch pill */}
                <div style={{ animationDelay: '0.08s' }} className="fx-in mb-7 inline-flex items-center gap-2 rounded-full border border-amber-200/25 bg-amber-200/[0.07] px-3.5 py-1.5">
                  <span className="relative flex size-1.5"><span className="absolute inline-flex size-full rounded-full bg-amber-300" style={{ animation: 'fxPulse 2s ease-in-out infinite' }} /><span className="relative inline-flex size-1.5 rounded-full bg-amber-300" /></span>
                  <span style={mono} className="text-[10px] uppercase tracking-[0.24em] text-amber-100/85 sm:text-[11px]">Opening soon<span aria-hidden className="mx-2 text-amber-100/40">·</span><span lang="ar" dir="rtl" className="normal-case tracking-normal">قريبًا</span></span>
                </div>

                {/* lockup */}
                <div style={{ animationDelay: '0.15s' }} className="fx-in mb-6 flex items-center gap-3">
                  <span className="flex size-11 items-center justify-center overflow-hidden rounded-2xl fx-hairline p-px">
                    <span className="flex size-full items-center justify-center rounded-[14px] bg-[#15100b]">
                      <Image src="/foxes1.png" alt="Foxes Technology" width={40} height={40} className="size-7 object-contain" priority />
                    </span>
                  </span>
                  <span style={serif} className="text-xl font-medium tracking-tight text-white sm:text-2xl">Foxes Technology</span>
                </div>

                {/* eyebrow */}
                <p style={{ ...mono, animationDelay: '0.22s' }} className="fx-in mb-5 flex items-center text-[10px] uppercase tracking-[0.22em] text-amber-200/75 sm:mb-6 sm:text-[11px]">
                  Egypt<GoldDot />GCC<GoldDot />MENA
                </p>

                {/* headline */}
                <h1 style={{ ...serif, animationDelay: '0.29s' }} className="fx-in text-[2.05rem] font-medium leading-[1.06] tracking-[-0.02em] text-white drop-shadow-[0_8px_34px_rgba(0,0,0,0.6)] sm:text-[3.4rem] sm:leading-[1.02] lg:text-[3.5rem]">
                  <span className="block">Booking tools</span>
                  <span className="fx-gold-shimmer block pb-[0.08em]">for tours</span>
                  <span className="block">and activities.</span>
                </h1>

                <p style={{ animationDelay: '0.36s' }} className="fx-in mx-auto mt-6 max-w-md text-[14.5px] font-light leading-relaxed text-amber-50/70 sm:text-[15.5px]">
                  Take direct bookings on your own website, answer guests day and night, and run the day from
                  one place. Access is opening in stages across Egypt, the GCC &amp; MENA.
                </p>

                <div style={{ animationDelay: '0.43s' }} className="fx-in mt-8 flex w-full flex-col items-center sm:mt-9">
                  <Waitlist email={email} setEmail={setEmail} onSubmit={handleSubmit} status={status} message={message} />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-10 lg:mt-0"><HomeScene paused={paused} onPause={setPaused} /></div>

          {/* slide label + dots */}
          <div style={{ animationDelay: '0.50s' }} className="fx-in mt-7 flex flex-col items-center gap-3 lg:col-span-2">
            <div className="flex h-4 items-center overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.span key={slide} style={mono} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.45, ease: EASE }} className="text-[10px] uppercase tracking-[0.3em] text-amber-100/70">
                  {SLIDE_NAMES[slide]}
                </motion.span>
              </AnimatePresence>
            </div>
            <div className="flex items-center justify-center gap-2">
              {HERO_SLIDES.map((_, i) => (
                <button key={i} type="button" onClick={() => setSlide(i)} aria-label={`View ${SLIDE_NAMES[i]}`} className={`h-1.5 rounded-full transition-all duration-500 ${slide === i ? 'w-7 bg-gradient-to-r from-amber-200 to-amber-400' : 'w-1.5 bg-white/25 hover:bg-white/45'}`} />
              ))}
            </div>
          </div>
        </div>

        {/* scroll cue */}
        <div className="pointer-events-none absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 sm:flex" style={{ animation: 'fxBob 2.4s ease-in-out infinite' }}>
          <span style={mono} className="text-[9px] uppercase tracking-[0.3em] text-amber-100/40">Scroll</span>
          <span className="h-8 w-px bg-gradient-to-b from-amber-200/50 to-transparent" />
        </div>
      </section>

      {/* ===== STATS ===== */}
      <section className="relative overflow-hidden overflow-clip border-y border-white/[0.06] bg-[#0c0a07]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_120%_at_50%_0%,rgba(234,170,80,0.08),transparent_70%)]" />
        <div className="relative mx-auto grid max-w-4xl grid-cols-3 gap-y-10 px-6 py-16 sm:py-20">
          {STATS.map((s) => (
            <div key={s.l} className="fx-rise flex flex-col items-center text-center">
              <span style={serif} className="fx-gold text-5xl font-medium leading-none sm:text-6xl">{s.n}</span>
              <span style={mono} className="mt-3 text-[10px] uppercase tracking-[0.24em] text-amber-50/45 sm:text-[11px]">{s.l}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ===== FAQ ===== */}
      <section className="relative overflow-hidden overflow-clip">
        <Image src="/coming-soon/egypt.png" alt="" fill sizes="100vw" className="object-cover opacity-[0.08]" />
        <div className="absolute inset-0 bg-[#0a0806]/90" />
        <div className="relative mx-auto max-w-3xl px-6 py-20 sm:py-28">
          <div className="fx-rise mb-12 text-center">
            <p style={mono} className="mb-4 text-[10px] uppercase tracking-[0.32em] text-amber-200/65 sm:text-[11px]">Good to know</p>
            <h2 style={serif} className="text-3xl font-medium text-white sm:text-4xl lg:text-[3.25rem]">Questions, <span className="fx-gold">answered.</span></h2>
          </div>
          <div className="fx-rise rounded-[1.6rem] fx-hairline p-px">
            <div className="overflow-hidden rounded-[1.55rem] bg-[#100c08]/80 px-5 backdrop-blur-xl sm:px-7">
              <div className="divide-y divide-white/[0.07]">
                {FAQS.map((f, i) => (
                  <div key={i}>
                    <button onClick={() => setOpenFaq(openFaq === i ? null : i)} className="flex w-full items-center justify-between gap-4 py-5 text-left">
                      <span className="text-[15px] font-medium text-amber-50/90">{f.q}</span>
                      <motion.span animate={{ rotate: openFaq === i ? 45 : 0 }} className="shrink-0 text-xl font-light text-amber-200/70">+</motion.span>
                    </button>
                    <AnimatePresence>
                      {openFaq === i && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
                          <p className="pb-6 text-sm leading-relaxed text-amber-50/60">{f.a}</p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===== FINAL CTA ===== */}
      <section className="relative overflow-hidden overflow-clip">
        <Image src="/coming-soon/saudi.png" alt="" fill sizes="100vw" className="object-cover opacity-25" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0a0806] via-[#0a0806]/85 to-[#0a0806]" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 size-[70vw] max-w-[680px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(234,170,80,0.16),transparent_64%)] blur-3xl" />
        <div className="fx-rise relative z-10 mx-auto w-full max-w-xl px-5 py-20 sm:py-28">
          <div className="relative rounded-[2.1rem] fx-hairline p-px shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)]">
            <div className="relative overflow-hidden rounded-[2.05rem] bg-[#0d0a07]/75 px-7 py-12 text-center backdrop-blur-2xl sm:px-12 sm:py-14">
              <Sparkles className="mx-auto mb-5 size-6 text-amber-300" strokeWidth={1.5} />
              <h2 style={serif} className="text-3xl font-medium leading-tight text-white sm:text-4xl lg:text-[2.9rem]">Be the first <span className="fx-gold">through the door.</span></h2>
              <p className="mx-auto mt-4 max-w-md text-[15px] text-amber-50/65">Join the priority list and we will email you as soon as access opens.</p>
              <div className="mt-9 flex w-full flex-col items-center">
                <Waitlist email={email} setEmail={setEmail} onSubmit={handleSubmit} status={status} message={message} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===== FOOTER ===== */}
      <footer className="border-t border-white/[0.06] bg-[#0c0a07] px-6 py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 sm:flex-row">
          <div className="flex items-center gap-2.5">
            <Image src="/foxes1.png" alt="" width={26} height={26} className="size-6 object-contain" />
            <span style={serif} className="text-sm tracking-wide text-amber-50/70">Foxes Technology</span>
          </div>
          <div style={mono} className="flex gap-7 text-[11px] uppercase tracking-[0.22em] text-amber-50/60">
            <a href="/request-access?source=foxestechnology" className="transition-colors hover:text-amber-100">Request access</a>
          </div>
          <span className="text-[11px] text-amber-50/60">© 2026 Foxes Technology · Egypt · GCC · MENA</span>
        </div>
      </footer>
    </div>
  );
}
