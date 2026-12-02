import { useEffect, useRef, useState } from 'react';
import animationData from '@/assets/lottie/taskmate-loader.json';

/**
 * Lottie loader: a ring and a check mark that draw themselves, hold, then erase (3 s loop).
 * Source file: src/assets/lottie/taskmate-loader.json (200x200, 30 fps, purple #7a54b8).
 * lottie-web is imported lazily so it never sits in the public landing bundle.
 */
const LIGHT: [number, number, number, number] = [0.478, 0.329, 0.722, 1]; // #7a54b8
const DARK: [number, number, number, number] = [0.718, 0.612, 1, 1]; // #b79cff
const REST_FRAME = 50; // a finished check, shown when the user prefers reduced motion

const recolor = (data: unknown, color: number[]) => {
  const clone = JSON.parse(JSON.stringify(data));
  const walk = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (n && typeof n === 'object') {
      const o = n as Record<string, unknown>;
      if (o.ty === 'st' && o.c && typeof o.c === 'object') (o.c as { k: number[] }).k = color;
      Object.values(o).forEach(walk);
    }
  };
  walk(clone);
  return clone;
};

const TaskMateLoader = ({ size = 112, className }: { size?: number; className?: string }) => {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let anim: { destroy: () => void } | undefined;
    let cancelled = false;
    const dark = document.documentElement.classList.contains('dark');
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    import('lottie-web/build/player/lottie_light')
      .then((mod) => {
        if (cancelled || !host.current) return;
        const lottie = mod.default;
        const a = lottie.loadAnimation({
          container: host.current,
          renderer: 'svg',
          loop: true,
          autoplay: !reduce,
          animationData: recolor(animationData, dark ? DARK : LIGHT),
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
        });
        if (reduce) a.goToAndStop(REST_FRAME, true);
        anim = a;
        setReady(true);
      })
      .catch(() => undefined); // the CSS ring below stays as the fallback
    return () => {
      cancelled = true;
      anim?.destroy();
    };
  }, []);

  return (
    <div className={className} style={{ width: size, height: size, position: 'relative' }} aria-hidden="true">
      <div ref={host} style={{ width: '100%', height: '100%', opacity: ready ? 1 : 0, transition: 'opacity .2s' }} />
      {!ready && (
        <span
          className="absolute inset-[14%] rounded-full border-[5px] border-[#7a54b8]/20 border-t-[#7a54b8] motion-safe:animate-spin dark:border-[#b79cff]/20 dark:border-t-[#b79cff]"
          style={{ animationDuration: '0.9s' }}
        />
      )}
    </div>
  );
};

export default TaskMateLoader;
