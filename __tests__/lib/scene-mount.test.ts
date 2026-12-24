/** The scene is an upgrade over a still picture: these check every way it must step aside. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountScene, refusal, whenQuiet, type Scene } from '@/lib/scene/mount';

type Fake = { matches?: string[]; nav?: Record<string, unknown>; webgl?: boolean };
const device = ({ matches = [], nav = {}, webgl = true }: Fake = {}) => ({
  matchMedia: (q: string) => ({ matches: matches.some((m) => q.includes(m)) }),
  navigator: { hardwareConcurrency: 8, ...nav },
  WebGL2RenderingContext: webgl ? class {} : undefined,
}) as unknown as Window & typeof globalThis;

describe('who keeps the still picture', () => {
  it.each([
    ['reduced motion', { matches: ['reduced-motion'] }, 'reduced-motion'],
    ['a reduced-data preference', { matches: ['reduced-data'] }, 'save-data'],
    ['data saver', { nav: { connection: { saveData: true } } }, 'save-data'],
    ['a slow connection', { nav: { connection: { effectiveType: '2g' } } }, 'slow-network'],
    ['a very slow connection', { nav: { connection: { effectiveType: 'slow-2g' } } }, 'slow-network'],
    ['little memory', { nav: { deviceMemory: 2 } }, 'weak-device'],
    ['few processor cores', { nav: { hardwareConcurrency: 2 } }, 'weak-device'],
    ['no WebGL', { webgl: false }, 'no-webgl'],
  ] as Array<[string, Fake, string]>)('%s', (_, fake, why) => expect(refusal(device(fake))).toBe(why));

  it('lets a capable device run it, and does not read missing hints as weakness', () => {
    expect(refusal(device())).toBeNull();
    expect(refusal(device({ nav: { connection: { effectiveType: '3g' } } }))).toBeNull();
    expect(refusal(device({ nav: { hardwareConcurrency: undefined, connection: { effectiveType: '4g' } } }))).toBeNull();
  });
});

describe('waiting for the page', () => {
  it('starts nothing before the load event, and nothing after being cancelled', () => {
    vi.useFakeTimers(); const run = vi.fn(); let loaded = () => {};
    const win = { document: { readyState: 'loading' }, addEventListener: (_: string, f: () => void) => { loaded = f; }, removeEventListener: vi.fn(), setTimeout: (f: () => void, n: number) => setTimeout(f, n), clearTimeout } as unknown as Window & typeof globalThis;
    const cancel = whenQuiet(run, win); vi.advanceTimersByTime(10_000); expect(run).not.toHaveBeenCalled();
    loaded(); vi.advanceTimersByTime(700); expect(run).toHaveBeenCalledTimes(1);
    const other = vi.fn(); const stop = whenQuiet(other, win); loaded(); stop(); vi.advanceTimersByTime(700); expect(other).not.toHaveBeenCalled();
    cancel(); vi.useRealTimers();
  });
});

describe('mounting', () => {
  let see: (visible: boolean) => void; let frames: Array<(t: number) => void>; let now: number; let lose: ReturnType<typeof vi.fn>;
  const step = (gap = 34) => { now += gap; const f = frames.shift(); f?.(now); return Boolean(f); };
  const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); };
  const make = (moving = true) => { const scene = { renderer: { draw: vi.fn(), dispose: vi.fn() }, frame: vi.fn(() => moving), view: vi.fn(), theme: vi.fn() }; return { scene, load: vi.fn(async () => () => scene as unknown as Scene) }; };
  const host = () => { const el = document.createElement('div'); Object.defineProperties(el, { clientWidth: { value: 400 }, clientHeight: { value: 300 } }); document.body.append(el); return el; };

  beforeEach(() => {
    frames = []; now = 1000; lose = vi.fn();
    vi.stubGlobal('WebGL2RenderingContext', class {}); vi.stubGlobal('requestIdleCallback', (f: () => void) => { f(); return 1; }); vi.stubGlobal('cancelIdleCallback', vi.fn());
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: (e: Array<{ isIntersecting: boolean }>) => void) { see = (v) => cb([{ isIntersecting: v }]); } observe() {} disconnect() {} });
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => { frames.push(f); return frames.length; }); vi.stubGlobal('cancelAnimationFrame', () => { frames = []; });
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8, configurable: true });
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ getExtension: () => ({ loseContext: lose }) })) as never;
  });
  afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ''; });

  it('fetches nothing until the box is near the screen', async () => {
    const { load } = make(); const el = host(); mountScene(el, { load }); await settle();
    expect(load).not.toHaveBeenCalled(); see(false); await settle(); expect(load).not.toHaveBeenCalled();
    see(true); await settle(); expect(load).toHaveBeenCalledTimes(1);
  });

  it('hides the canvas from assistive technology and the keyboard, and leaves vertical scrolling to the page', async () => {
    const { load } = make(); const el = host(); mountScene(el, { load, drag: { yaw: 1, up: 1, down: 1 } }); see(true); await settle();
    const canvas = el.querySelector('canvas')!; expect(canvas).toHaveAttribute('aria-hidden', 'true'); expect(canvas.tabIndex).toBe(-1); expect(canvas.style.touchAction).toBe('pan-y pinch-zoom');
    expect(el.dataset.scene).toBe('still'); step(); expect(el.dataset.scene).toBe('live');
  });

  it('stops drawing off screen, starts again on return, and stops when paused', async () => {
    const { load, scene } = make(); const el = host(); const m = mountScene(el, { load }); see(true); await settle(); step(); step(); const drawn = scene.renderer.draw.mock.calls.length;
    see(false); expect(step()).toBe(false); expect(scene.renderer.draw).toHaveBeenCalledTimes(drawn); see(true); expect(step()).toBe(true);
    m.pause(true); expect(el.dataset.scene).toBe('paused'); expect(step()).toBe(false); m.pause(false); expect(step()).toBe(true);
  });

  it('stops drawing by itself when nothing is moving', async () => {
    const { load } = make(false); const m = mountScene(host(), { load }); see(true); await settle(); expect(step()).toBe(true); expect(step()).toBe(false); m.view('other'); expect(step()).toBe(true);
  });

  it('gives a device that cannot keep up the still picture back', async () => {
    const { load, scene } = make(); const el = host(); mountScene(el, { load }); see(true); await settle();
    for (let i = 0; i < 200 && step(90); i++); expect(el.dataset.scene).toBe('still'); expect(el.dataset.sceneReason).toBe('slow'); expect(el.querySelector('canvas')).toBeNull(); expect(scene.renderer.dispose).toHaveBeenCalled(); expect(lose).toHaveBeenCalled();
  });

  it('goes back to the still picture when the download, the start or a frame fails', async () => {
    for (const load of [async () => { throw new Error('offline'); }, async () => () => { throw new Error('shader'); }]) { const el = host(); mountScene(el, { load }); see(true); await settle(); expect(el.dataset.sceneReason).toBe('error'); expect(el.querySelector('canvas')).toBeNull(); }
    const { load, scene } = make(); scene.frame.mockImplementation(() => { throw new Error('frame'); }); const el = host(); mountScene(el, { load }); see(true); await settle(); step(); expect(el.dataset.sceneReason).toBe('error'); expect(el.querySelector('canvas')).toBeNull();
  });

  it('goes back to the still picture when the browser takes the graphics context away or refuses it', async () => {
    const { load } = make(); const el = host(); mountScene(el, { load }); see(true); await settle(); step(); el.querySelector('canvas')!.dispatchEvent(new Event('webglcontextlost', { cancelable: true })); expect(el.dataset.sceneReason).toBe('context-lost'); expect(el.querySelector('canvas')).toBeNull();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never; const other = host(); mountScene(other, { load }); see(true); await settle(); expect(other.dataset.sceneReason).toBe('no-webgl');
  });

  it('releases everything on leaving, even in the middle of starting', async () => {
    const { load, scene } = make(); const el = host(); const m = mountScene(el, { load }); see(true); m.dispose(); await settle(); expect(el.querySelector('canvas')).toBeNull();
    const el2 = host(); const m2 = mountScene(el2, { load }); see(true); await settle(); step(); m2.dispose(); expect(scene.renderer.dispose).toHaveBeenCalled(); expect(step()).toBe(false);
  });
});
