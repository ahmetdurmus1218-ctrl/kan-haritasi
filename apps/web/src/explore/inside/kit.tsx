import { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { CameraControlsImpl } from '@react-three/drei';
import { BufferGeometry, Color, Fog, IcosahedronGeometry, LatheGeometry, Vector2, Vector3 } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { InsideState } from './state';
import type { SceneParams } from './personal';

export { rng } from './rng';

/**
 * İçeri-gir sahneleri için ortak araçlar. Bu sahnelerdeki her şey prosedürel ve temsilidir
 * (gerçek mikroskopi verisi değildir); arayüz bunu sürekli etiketler.
 */

export interface InsideSceneProps {
  state: InsideState;
  onSelect: (key: string | null) => void;
  reducedMotion: boolean;
  /** Kişinin değerlerinden türetilen sahne düğmeleri (1 = tipik düzey). */
  params: SceneParams;
  /** Sahneye girilen yapı (ör. "adrenals"); aynı sahne farklı organlarda küçük farklarla gösterilebilir. */
  origin?: string;
  /** Arayüz teması: açık temada sahne arka planı aydınlanır. */
  theme?: 'light' | 'dark';
  /** "İçine gir" derinliği (0 = katman, 1+ = kript → epitel → hücre): kamera seçili katmana giderek yaklaşır. */
  depth?: number;
}

/** Tipik sayıyı düğmeye göre ölçekler (tamsayı, sınırlı). */
export function scaled(base: number, factor: number | undefined, max = base * 3): number {
  return Math.max(0, Math.min(Math.round(max), Math.round(base * (factor ?? 1))));
}

/** Sahnelerin içinde bulunduğu arayüz teması (Canvas içinde sağlanır). */
export const SceneThemeContext = createContext<'light' | 'dark'>('dark');

const LIGHT_FIELD = new Color('#eef3f8');

/**
 * Açık temada koyu doku arka planı aydınlık bir "mikroskop alanına" çekilir; rengin tonu korunur
 * ki sahneler birbirinden ayırt edilsin.
 */
export function themedColor(hex: string, theme: 'light' | 'dark', amount = 0.8): Color {
  const c = new Color(hex);
  return theme === 'light' ? c.lerp(LIGHT_FIELD, amount) : c;
}

/** Dikey ekranda çekimlerin geri çekilme katı (sis de aynı oranda uzağa alınır). */
const PORTRAIT_BACK = 1.35;
const usePortrait = () => useThree((s) => s.size.width / Math.max(1, s.size.height) < 0.8);

/** Sahne ortamı: arka plan, sis ve ortam ışığı yoğunluğu; sahneden çıkınca geri alınır. */
export function useAtmosphere(background: string, fog: [string, number, number] | null, envIntensity = 0.35, fogScale?: number) {
  const portrait = usePortrait();
  // Kamera dikey ekranda geri çekildiği kadar sis de uzaklaşır; yoksa nesne sise gömülür
  const far = fogScale ?? (portrait ? PORTRAIT_BACK : 1);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const theme = useContext(SceneThemeContext);
  useEffect(() => {
    const prev = { bg: scene.background, fog: scene.fog, env: scene.environmentIntensity };
    scene.background = themedColor(background, theme);
    scene.fog = fog ? new Fog(themedColor(fog[0], theme), fog[1] * far * (theme === 'light' ? 1.4 : 1), fog[2] * far * (theme === 'light' ? 1.4 : 1)) : null;
    scene.environmentIntensity = theme === 'light' ? envIntensity * 1.6 : envIntensity;
    invalidate();
    return () => {
      scene.background = prev.bg;
      scene.fog = prev.fog;
      scene.environmentIntensity = prev.env;
    };
  }, [scene, background, fog?.[0], fog?.[1], fog?.[2], far, envIntensity, invalidate, theme]); // eslint-disable-line react-hooks/exhaustive-deps
}

export interface Shot {
  position: [number, number, number];
  target: [number, number, number];
  /** Aynı aşamada derine inildikçe dönülen ayrıntı. */
  close?: [number, number, number];
}

/** Bu aşamanın iç dünyada kaçıncı kez gösterildiği (0: ilk). */
export const StageDepthContext = createContext(0);

/** Sahneye girerken kamerayı hemen yerleştirir, sonra aşama çekimine yumuşakça gider. */
export function useStageCamera(shot: Shot, limits: { min: number; max: number; /** Sahne dikey ekrana kendi uyar. */ fitted?: boolean }, entry?: Shot) {
  const controls = useThree((s) => s.controls) as unknown as CameraControlsImpl | null;
  const placed = useRef(false);
  // Çekimler geniş ekrana göre yazıldı: dikey ekranda aynı yön korunup geri çekilir, nesne yanlardan taşmaz
  const portrait = usePortrait() && !limits.fitted;
  // Aynı aşamayı paylaşan ardışık basamaklarda (ör. Nefron → Henle kulpu) kamera her seferinde biraz yaklaşır
  const depth = useContext(StageDepthContext);
  const near = limits.fitted ? 1 : Math.pow(0.8, Math.min(3, depth));
  // Derine indikçe yalnızca yaklaşılmaz, asıl anlatılan ayrıntıya (ör. tüy hücresinin tepesindeki stereosilya) da dönülür
  const goal: Shot = depth > 0 && shot.close ? { position: shot.position.map((v, i) => v + shot.close![i]! - shot.target[i]!) as Shot['position'], target: shot.close } : shot;
  useEffect(() => {
    if (!controls) return;
    const back = portrait ? PORTRAIT_BACK : 1;
    const eye = (s: Shot) => s.position.map((v, i) => s.target[i]! + (v - s.target[i]!) * back * (s === goal ? near : 1)) as Shot['position'];
    controls.minDistance = limits.min;
    controls.maxDistance = limits.max * back;
    if (!placed.current) {
      placed.current = true;
      const e = entry ?? goal;
      void controls.setFocalOffset(0, 0, 0, false);
      void controls.setLookAt(...eye(e), ...e.target, false);
    }
    void controls.setLookAt(...eye(goal), ...goal.target, true);
  }, [controls, portrait, near, goal.position.join(), goal.target.join(), limits.min, limits.max]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Zaman çubuğu: kullanıcı süreci elle kaydırırken sahnenin saatini buradan alır (yoksa saat kendi akar).
 *   time  sahne saati (saniye); beat  kalp atımının evresi (0–1, tam sayı kısmı: kaçıncı atım)
 */
export interface SimScrub {
  time: number | null;
  beat: number | null;
  redraw: () => void;
}
export const SimScrubContext = createContext<{ current: SimScrub } | null>(null);

/** Yalnızca oynatılırken ve hıza göre ilerleyen simülasyon saati. */
export function useSimClock(state: InsideState, reducedMotion: boolean) {
  const time = useRef(0);
  const invalidate = useThree((s) => s.invalidate);
  const live = useRef({ playing: state.playing, speed: state.speed });
  live.current = { playing: state.playing, speed: state.speed };
  const scrub = useContext(SimScrubContext);
  useEffect(() => {
    if (!scrub) return;
    const s = scrub.current;
    s.redraw = invalidate;
    return () => {
      s.redraw = () => undefined;
    };
  }, [scrub, invalidate]);
  useFrame((_, dt) => {
    const at = scrub?.current.time;
    if (at !== null && at !== undefined) {
      if (time.current !== at) invalidate();
      time.current = at;
      return;
    }
    if (!live.current.playing) return;
    time.current += Math.min(dt, 0.05) * live.current.speed * (reducedMotion ? 0.35 : 1);
    invalidate();
  });
  useEffect(() => invalidate(), [state.playing, state.speed, state.stage, invalidate]);
  return time;
}

/** Değeri hedefe yumuşakça yaklaştıran yardımcı (aşama geçişlerinde ani sıçrama olmasın). */
export function useEased(target: number, rate = 1.6) {
  const v = useRef(target);
  const t = useRef(target);
  t.current = target;
  const invalidate = useThree((s) => s.invalidate);
  useFrame((_, dt) => {
    const d = t.current - v.current;
    if (Math.abs(d) < 1e-4) {
      v.current = t.current;
      return;
    }
    v.current += d * (1 - Math.exp(-Math.min(dt, 0.1) * rate));
    invalidate();
  });
  return v;
}

/** Alyuvar: Evans–Fung bikonkav disk profili (çap 1). */
export function rbcGeometry(segments = 28): BufferGeometry {
  const pts: Vector2[] = [];
  const n = 14;
  const h = (rho: number) => 0.5 * Math.sqrt(Math.max(0, 1 - rho * rho)) * (0.207 + 2.003 * rho * rho - 1.123 * rho ** 4);
  for (let i = 0; i <= n; i++) {
    const rho = Math.sin((i / n) * (Math.PI / 2));
    pts.push(new Vector2(rho * 0.5, h(rho) * 0.5));
  }
  for (let i = n - 1; i >= 0; i--) {
    const rho = Math.sin((i / n) * (Math.PI / 2));
    pts.push(new Vector2(rho * 0.5, -h(rho) * 0.5));
  }
  const g = new LatheGeometry(pts, segments);
  g.computeVertexNormals();
  return g;
}

/** Hafif pürüzlü küre (hücre yüzeyi). */
export function bumpySphere(detail = 2, amount = 0.08, seed = 1): BufferGeometry {
  const raw = new IcosahedronGeometry(1, detail + 1);
  raw.deleteAttribute('normal');
  raw.deleteAttribute('uv');
  // Köşeleri birleştir: yumuşak normaller (köşeli "low-poly" görünüm olmasın)
  const g = mergeVertices(raw);
  raw.dispose();
  const pos = g.attributes.position!;
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = Math.sin(v.x * 5.1 + seed) * Math.sin(v.y * 4.3 + seed * 2) * Math.sin(v.z * 6.7 + seed * 3);
    v.multiplyScalar(1 + n * amount);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Işık: kamerayı izleyen yumuşak nokta ışığı (endoskop hissi). */
export function Headlight({ intensity = 5, color = '#ffe8e0', distance = 9 }: { intensity?: number; color?: string; distance?: number }) {
  const ref = useRef<import('three').PointLight>(null);
  const camera = useThree((s) => s.camera);
  useFrame(() => {
    ref.current?.position.copy(camera.position);
  });
  return <pointLight ref={ref} intensity={intensity} color={color} distance={distance} decay={1.4} />;
}

export function useDisposable<T extends { dispose: () => void }>(factory: () => T, deps: unknown[] = []): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(factory, deps);
  useEffect(() => () => value.dispose(), [value]);
  return value;
}
