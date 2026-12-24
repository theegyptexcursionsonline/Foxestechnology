"use client";
/**
 * Holds a scene and its still picture in one box of fixed size, so nothing moves when the scene
 * arrives. `children` is the still picture and is all a visitor without scenes ever sees.
 *
 * Shared file: keep it identical in every Foxes site that has a scene.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { mountScene, type Mounted, type MountOptions, type SceneState } from "./mount";

type Props = { load: MountOptions["load"]; children: ReactNode; className?: string; view?: string; theme?: string; paused?: boolean; drag?: MountOptions["drag"]; onState?: (state: SceneState) => void };

export function SceneStage({ load, children, className, view, theme, paused = false, drag, onState }: Props) {
  const host = useRef<HTMLDivElement>(null); const mounted = useRef<Mounted | null>(null); const first = useRef({ load, view, theme, drag, onState });
  useEffect(() => {
    if (!host.current) return; const m = mountScene(host.current, first.current); mounted.current = m;
    return () => { mounted.current = null; m.dispose(); };
  }, []);
  useEffect(() => { if (view) mounted.current?.view(view); }, [view]);
  useEffect(() => { if (theme) mounted.current?.theme(theme); }, [theme]);
  useEffect(() => { mounted.current?.pause(paused); }, [paused]);
  return <div ref={host} className={className} data-scene="still">{children}</div>;
}
