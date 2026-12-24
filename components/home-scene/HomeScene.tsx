'use client';

import { useState } from 'react';
import { CalendarCheck, MessageCircle, Pause, Play, Route } from 'lucide-react';
import { SceneStage } from '@/lib/scene/stage';
import type { SceneState } from '@/lib/scene/mount';
import type { HomeView } from './scene';

const loadScene = () => import('./scene').then((m) => m.createHomeScene);
const TURN = { yaw: 0.9, up: 0.45, down: 0.2 };

const STEPS: Array<{ view: HomeView; label: string; line: string; Icon: typeof Route }> = [
  { view: 'book', label: 'Book', line: 'Guests book on your own website.', Icon: CalendarCheck },
  { view: 'answer', label: 'Answer', line: 'Their questions get answered there too, by voice and by search.', Icon: MessageCircle },
  { view: 'run', label: 'Run the day', line: 'Every trip sits in one place for your team.', Icon: Route },
];

/**
 * What the software does, as a small world a visitor can turn. The words beside it say the same
 * thing, so nothing is lost where the scene does not run.
 */
export default function HomeScene({ paused, onPause }: { paused: boolean; onPause: (paused: boolean) => void }) {
  const [view, setView] = useState<HomeView>('book');
  const [state, setState] = useState<SceneState>('still');
  const step = STEPS.find((s) => s.view === view)!;
  return (
    <div className="relative mx-auto w-full max-w-[720px]">
      <SceneStage load={loadScene} view={view} paused={paused} drag={TURN} onState={setState} className="relative aspect-[1.12] w-full">
        {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed */}
        <img src="/home-scene/still.webp" srcSet="/home-scene/still-phone.webp 780w, /home-scene/still.webp 1440w" sizes="(max-width: 1023px) 100vw, 720px" alt="" width={1440} height={1286} loading="lazy" fetchPriority="low" decoding="async" className={`absolute inset-0 size-full transition-opacity duration-700 ${state === 'still' ? '' : 'opacity-0'}`} />
      </SceneStage>
      <div className="relative -mt-2 flex flex-col items-center gap-3 sm:-mt-6">
        <div role="group" aria-label="What it does" className="flex w-full max-w-md items-center gap-1 rounded-full border border-white/10 bg-[#120d09]/80 p-1 backdrop-blur-xl">
          {STEPS.map(({ view: v, label, Icon }) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 ${view === v ? 'bg-amber-300 text-[#1a1206]' : 'text-amber-50/85 hover:text-white'}`}>
              <Icon className="size-4 shrink-0" aria-hidden /> {label}
            </button>
          ))}
        </div>
        <p aria-live="polite" className="min-h-[2.6rem] max-w-sm text-center text-[15px] leading-snug text-amber-50/85 sm:min-h-[1.4rem] sm:max-w-none">{step.line}</p>
      </div>
      {state !== 'still' && (
        <button type="button" onClick={() => onPause(!paused)} aria-label={paused ? 'Play the animation' : 'Pause the animation'} className="absolute right-2 top-2 inline-flex size-11 items-center justify-center rounded-full border border-white/15 bg-[#120d09]/70 text-amber-50/90 backdrop-blur transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-200">
          {paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
        </button>
      )}
    </div>
  );
}
