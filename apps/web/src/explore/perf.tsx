import { useEffect, useRef } from 'react';
import { events as pointerEvents, useFrame } from '@react-three/fiber';
import { Matrix4 } from 'three';

/**
 * Parmakla ya da düğme basılıyken sürüklerken üzerine gelme denetimi yapılmaz: her harekette bütün
 * vücudun üçgenlerini taramak döndürmeyi kastırır. Dokunma (tıklama) etkilenmez.
 */
export const sceneEvents: typeof pointerEvents = (store) => {
  const m = pointerEvents(store);
  const move = m.handlers?.onPointerMove;
  if (m.handlers && move)
    m.handlers.onPointerMove = (e: Event) => {
      const p = e as PointerEvent;
      if (p.pointerType === 'touch' || p.buttons) return;
      move(e as never);
    };
  return m;
};

const MAX = 1.75;
const base = (max: number) => Math.min(globalThis.devicePixelRatio || 1, max);
/** Bu cihaz hareketli sahnede akıcı çizemiyor (bir kez ölçülür, oturum boyunca hatırlanır). */
let slow = false;
let lowered = false;
const lower = (max: number) => Math.max(0.8, base(max) * 0.6);

/** Tuvalin şu anki çözünürlük oranı (hareket sırasında düşürülmüş olabilir). */
export const sceneDpr = (max = MAX) => (lowered ? lower(max) : base(max));

/** Akıcılık sınırı: kare başına bu süreden uzunsa (ms) hareket sırasında çözünürlük düşer. */
const BUDGET = 24;

/** Yavaş telefonda yalnız kamera hareket ederken daha az piksel çizilir; durunca görüntü yeniden netleşir. */
export function MotionDpr({ max = MAX }: { max?: number }) {
  const st = useRef({ last: new Matrix4(), t: 0, moved: 0, avg: 0, timer: 0 });
  useFrame(({ camera, setDpr, viewport, invalidate }) => {
    const s = st.current;
    const now = performance.now();
    const e = camera.matrixWorld.elements;
    const l = s.last.elements;
    const moving = e.some((v, i) => Math.abs(v - l[i]!) > 4e-4);
    if (moving) {
      s.last.copy(camera.matrixWorld);
      if (now - s.moved < 1200 && s.t) s.avg = s.avg ? s.avg * 0.75 + (now - s.t) * 0.25 : now - s.t;
      s.moved = now;
      if (s.avg > BUDGET) slow = true;
    }
    s.t = now;
    lowered = slow && now - s.moved < 160;
    const want = sceneDpr(max);
    if (Math.abs(viewport.dpr - want) > 0.01) setDpr(want);
    if (lowered) {
      window.clearTimeout(s.timer);
      s.timer = window.setTimeout(invalidate, 180);
    }
  });
  useEffect(
    () => () => {
      window.clearTimeout(st.current.timer);
      lowered = false;
    },
    [],
  );
  return null;
}
