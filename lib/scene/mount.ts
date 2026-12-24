/**
 * Decides whether a scene may run on this device, starts it only after the page has finished its
 * real work, and stops it whenever nobody can see it. The still picture under the canvas is the
 * default; the scene is an upgrade that can fail at any step without the visitor noticing.
 *
 * Shared file: keep it identical in every Foxes site that has a scene.
 */
import type { Renderer } from "./engine";

export type SceneState = "still" | "live" | "paused";
export type Pointer = { yaw: number; pitch: number; dragging: boolean };
export type Scene = {
  renderer: Renderer;
  /** Move things for this moment. Return false when nothing is moving, and drawing stops until the next change. */
  frame(time: number, delta: number, pointer: Pointer, aspect: number): boolean;
  view?(name: string, instant: boolean): void;
  theme?(name: string): void;
};
export type SceneFactory = (gl: WebGL2RenderingContext, options: { small: boolean }) => Scene | Promise<Scene>;
export type MountOptions = {
  load: () => Promise<SceneFactory>;
  view?: string; theme?: string;
  /** How far a drag may turn and tilt the view, in radians; no value means no dragging. */
  drag?: { yaw: number; up: number; down: number };
  onState?: (state: SceneState) => void;
};
export type Mounted = { view(name: string): void; theme(name: string): void; pause(on: boolean): void; dispose(): void };

type Hints = { saveData?: boolean; effectiveType?: string };

/** Why a scene must stay a still picture on this device, or null when it may run. */
export function refusal(win: Window & typeof globalThis = window): string | null {
  const nav = win.navigator as Navigator & { connection?: Hints; deviceMemory?: number };
  if (win.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return "reduced-motion";
  if (win.matchMedia?.("(prefers-reduced-data: reduce)").matches || nav.connection?.saveData) return "save-data";
  // "3g" also covers ordinary phone lines with a long round trip, and a scene is smaller than one photo.
  if (/2g$/.test(nav.connection?.effectiveType ?? "")) return "slow-network";
  // Both are hints some browsers leave out; a missing hint is not a weak device.
  if ((nav.deviceMemory ?? 8) < 4 || (nav.hardwareConcurrency ?? 8) < 4) return "weak-device";
  if (typeof win.WebGL2RenderingContext === "undefined") return "no-webgl";
  return null;
}

/** After the load event, then when the main thread has a gap (Safari has no idle callback). */
export function whenQuiet(run: () => void, win: Window & typeof globalThis = window): () => void {
  let cancelled = false, timer = 0, idle = 0;
  const wait = () => {
    const go = () => { if (!cancelled) run(); };
    if (win.requestIdleCallback) idle = win.requestIdleCallback(go, { timeout: 4000 }); else timer = win.setTimeout(go, 600);
  };
  if (win.document.readyState === "complete") wait(); else win.addEventListener("load", wait, { once: true });
  return () => { cancelled = true; win.removeEventListener("load", wait); win.clearTimeout(timer); if (idle) win.cancelIdleCallback?.(idle); };
}

const SLOW_FRAME = 1000 / 19, SAMPLE = 24;

export function mountScene(host: HTMLElement, options: MountOptions): Mounted {
  let gone = false, scene: Scene | null = null, canvas: HTMLCanvasElement | null = null, gl: WebGL2RenderingContext | null = null;
  let seen = false, held = false, raf = 0, last = 0, clock = 0, quality = 1, busy = 0, slow = 0, counted = 0, loading = false;
  let view = options.view, theme = options.theme, stopWaiting = () => {};
  const pointer: Pointer = { yaw: 0, pitch: 0, dragging: false }; const cleanups: Array<() => void> = [];
  const report = (s: SceneState, why = "") => { host.dataset.scene = s; if (why) host.dataset.sceneReason = why; else delete host.dataset.sceneReason; options.onState?.(s); };

  const end = (why: string) => {
    cancelAnimationFrame(raf); raf = 0; cleanups.splice(0).forEach((f) => f());
    try { scene?.renderer.dispose(); gl?.getExtension("WEBGL_lose_context")?.loseContext(); } catch { /* the context is already gone */ }
    canvas?.remove(); scene = null; canvas = null; gl = null; if (!gone) report("still", why);
  };
  const resize = () => {
    if (!canvas) return false; const small = host.clientWidth < 600; const ratio = Math.min(devicePixelRatio || 1, small ? 2 : 1.75) * quality;
    const w = Math.max(1, Math.round(host.clientWidth * ratio)), h = Math.max(1, Math.round(host.clientHeight * ratio)); if (canvas.width === w && canvas.height === h) return false; canvas.width = w; canvas.height = h; return true;
  };
  const tick = (now: number) => {
    raf = 0; if (!scene || !canvas) return;
    // Idle movement is drawn at half rate to spare the battery; a hand or a change of view gets every frame.
    if (last && now - last < 28 && now > busy && !pointer.dragging) { ask(); return; }
    const gap = last ? now - last : 16; last = now; const delta = Math.min(gap, 500) / 1000; if (!held) clock += delta;
    let more: boolean;
    try { more = scene.frame(clock, held ? 0 : delta, pointer, canvas.width / canvas.height); scene.renderer.draw(canvas.width, canvas.height, clock); } catch { end("error"); return; }
    if (canvas.style.opacity !== "1") { canvas.style.opacity = "1"; report(held ? "paused" : "live"); }
    // A device that cannot keep up first gets fewer pixels, then the still picture back.
    // A gap over 250 ms is a hidden tab or a blocked page, not this scene being slow.
    if (gap < 250 && last && ++counted > 3) { slow += gap > SLOW_FRAME ? 1 : 0; if (counted >= SAMPLE + 3) { const bad = slow > SAMPLE * .6; counted = 3; slow = 0; if (bad) { if (quality <= .5) { end("slow"); return; } quality *= .7; resize(); } } }
    if ((more && !held) || pointer.dragging) ask(); else { last = 0; counted = 0; slow = 0; }
  };
  const ask = () => { if (!raf && scene && seen && !document.hidden) raf = requestAnimationFrame(tick); };
  const rest = () => { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; counted = 0; slow = 0; };

  const dragging = (target: HTMLCanvasElement) => {
    const limit = options.drag; if (!limit) return; let id = -1, x = 0, y = 0, yaw = 0, pitch = 0;
    // The page keeps vertical scrolling and pinch zoom; only sideways movement turns the scene.
    target.style.touchAction = "pan-y pinch-zoom"; target.style.cursor = "grab";
    const touched = () => { busy = performance.now() + 1800; ask(); };
    const down = (e: PointerEvent) => { if (e.button !== 0 || !e.isPrimary) return; id = e.pointerId; x = e.clientX; y = e.clientY; yaw = pointer.yaw; pitch = pointer.pitch; pointer.dragging = true; target.style.cursor = "grabbing"; target.setPointerCapture?.(id); touched(); };
    const move = (e: PointerEvent) => { if (e.pointerId !== id) return; const k = 3 / Math.max(320, host.clientWidth); pointer.yaw = Math.max(-limit.yaw, Math.min(limit.yaw, yaw - (e.clientX - x) * k)); if (e.pointerType === "mouse") pointer.pitch = Math.max(-limit.down, Math.min(limit.up, pitch + (e.clientY - y) * k)); ask(); };
    const up = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; pointer.dragging = false; target.style.cursor = "grab"; touched(); };
    target.addEventListener("pointerdown", down); target.addEventListener("pointermove", move); target.addEventListener("pointerup", up); target.addEventListener("pointercancel", up);
  };

  const start = async () => {
    if (loading || scene || gone) return; loading = true;
    try {
      const factory = await options.load(); if (gone) return;
      canvas = document.createElement("canvas"); canvas.setAttribute("aria-hidden", "true"); canvas.tabIndex = -1;
      Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", opacity: "0", transition: "opacity .6s ease" });
      gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
      if (!gl) { end("no-webgl"); return; }
      let lost = false; canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; if (scene) end("context-lost"); });
      const made = await factory(gl, { small: host.clientWidth < 600 }); if (gone || lost) { made.renderer.dispose(); gl.getExtension("WEBGL_lose_context")?.loseContext(); if (lost) end("context-lost"); return; }
      scene = made; if (theme) scene.theme?.(theme); if (view) scene.view?.(view, true);
      dragging(canvas); host.appendChild(canvas); resize();
      const sized = new ResizeObserver(() => { if (resize()) ask(); }); sized.observe(host); cleanups.push(() => sized.disconnect());
      const motion = matchMedia("(prefers-reduced-motion: reduce)"); const calm = () => { if (motion.matches) end("reduced-motion"); }; motion.addEventListener?.("change", calm); cleanups.push(() => motion.removeEventListener?.("change", calm));
      const hidden = () => { if (document.hidden) rest(); else ask(); }; document.addEventListener("visibilitychange", hidden); cleanups.push(() => document.removeEventListener("visibilitychange", hidden));
      ask();
    } catch { end("error"); }
  };

  const why = refusal(); report("still", why ?? "waiting");
  if (!why && typeof IntersectionObserver !== "undefined") {
    let asked = false;
    const sight = new IntersectionObserver((entries) => {
      seen = entries[entries.length - 1]!.isIntersecting; if (!seen) { rest(); return; }
      if (!asked) { asked = true; stopWaiting = whenQuiet(() => void start()); } else ask();
    }, { rootMargin: "120px 0px" });
    sight.observe(host); stopWaiting = () => {}; const stop = () => { sight.disconnect(); stopWaiting(); };
    return api(stop);
  }
  return api(() => {});

  function api(stop: () => void): Mounted {
    return {
      view(name) { view = name; pointer.yaw = 0; pointer.pitch = 0; scene?.view?.(name, held); busy = performance.now() + 1800; ask(); },
      theme(name) { if (name === theme) return; theme = name; scene?.theme?.(name); ask(); },
      pause(on) { held = on; if (scene) report(on ? "paused" : "live"); if (on) rest(); else ask(); },
      dispose() { gone = true; stop(); end("gone"); },
    };
  }
}
