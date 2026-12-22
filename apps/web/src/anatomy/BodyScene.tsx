import { type RefObject, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { Color, DoubleSide, FrontSide, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, type Plane, ShaderMaterial, SphereGeometry, ConeGeometry, TorusGeometry, CylinderGeometry, TubeGeometry, CatmullRomCurve3, Vector3, type BufferGeometry } from 'three';
import { partDef } from '@kh/catalog';
import type { ModelPart, PartElement } from './models';
import { PART_OPACITY, TRANSLUCENT, adaptedColor, colorFor, highlightColor } from './palette';
import type { StructureHighlight } from './highlight';
import { IDENTITY, MERGED_LAYER, type MergeGroup, mergeGroups, useMerged } from './merge';
import type { SchematicPart, SchematicShape } from './schematic';
import { type Surface, applySurface, setCutColor, surfaceFor, useLook } from './surface';
import { cutColor } from './section';
import { REGIONS, regionAt } from './regions';

/**
 * Vücut sahnesi: HRA modellerinden gelen yapılar + şematik bezler.
 * Görsel durum (saydamlık, parlama, nabız) tek bir animatörde yumuşakça hedefe akar;
 * böylece odak değişince organlar kesilmeden söner/belirir.
 */

export type SkinMode = 'xray' | 'solid' | 'hidden';

export interface PickInfo {
  structure: string;
  label: string | null;
  partId: string;
  /** Tek yapı (kemik, kas…) ise kaynak adları. */
  element?: PartElement | null;
  /** Tıklanan noktanın dünya koordinatı (bilgi bulutunun bağlandığı yer). */
  point?: [number, number, number];
}

export interface PointerInfo extends PickInfo {
  x: number;
  y: number;
}

export type AnyPart = ModelPart | SchematicPart;

export interface BodySceneProps {
  parts: ModelPart[];
  /** Kaynaklarda modeli olmayan yapıların şematik çizimleri. */
  schematic: SchematicPart[];
  visible: boolean;
  isVisible: (structure: string) => boolean;
  /** Yapı başına vurgu (tahlil sonucu). */
  highlights: Map<string, StructureHighlight>;
  /** Odak: bu yapılar tam görünür, diğerleri soluklaşır. null: hepsi görünür. */
  focus: Set<string> | null;
  /** Alt parça (damar) odaktaysa o parçaların kimlikleri. */
  focusParts: Set<string> | null;
  /** Odaktaki bölümü bu renge boyar ("Bana anlat"ta raporda geçen yer uzaktan da seçilsin diye). */
  partTint?: string;
  /** Odak dışındaki yapıların saydamlığı (varsayılan 0: çizilmez). Bütün vücudun göründüğü özet sahnesinde soluk kalırlar. */
  dim?: number;
  /** Kesitte hiç çizilmeyen parçalar (bölüm iç dünyasında yapının uzaktaki bölümleri). */
  away?: Set<string> | null;
  skinMode: SkinMode;
  accent: string;
  reducedMotion: boolean;
  onPick: (p: PickInfo) => void;
  onHover: (p: PointerInfo | null) => void;
  /** Kullanıcının gizlediği yapılar. */
  hidden: Set<string>;
  /** İzole: odak dışındaki yapılar hiç çizilmez (soluk değil). */
  isolate: boolean;
  /** İç anatomi: odaktaki organın dış bölümleri saydamlaşır, iç bölümleri öne çıkar. */
  innerView: boolean;
  /** Kesit düzlemi (null: kapalı). */
  clip: Plane | null;
  theme: 'light' | 'dark';
  /** Bölüm düzeyinde seçimin açık olduğu yapı (odaktaki organ); diğerleri bütün olarak vurgulanır. */
  partLevel: string | null;
  /**
   * Sonuçla ilişkisi olmayan yapılar: soluk ve gri çizilir (yine tıklanabilir). Böylece sonuçla ilişkili
   * organlar öne çıkar. null: kimse soluklaşmaz.
   */
  muted: Set<string> | null;
  /** Kesit görünümü (İçine gir): yapı düzeyindeki yarı saydamlık kalkar, kesit yüzü dolu görünür. */
  section?: boolean;
  /** Vücuttan ayrılmış yapı: parçaları bu kadar kaydırılarak (metre) vücudun önünde çizilir. */
  detach?: { structure: string; offset: [number, number, number] } | null;
}

const noRaycast = () => null;
const PROXY = { khProxy: true };

/**
 * Bir organa odaklanınca onun yüzeyinde/köküne bağlı yapılar da soluklaşmaz (ör. kalpte koroner
 * damarlar ve büyük damar kökleri): atlas görünümündeki gibi organ kendi damarlarıyla görünür.
 */
const COMPANIONS: Record<string, string[]> = {
  heart: ['coronary-arteries', 'aorta', 'pulmonary-vessels'],
};
function companionInFocus(focus: Set<string>, structure: string): boolean {
  for (const f of focus) if (COMPANIONS[f]?.includes(structure)) return true;
  return false;
}
/** Odak dışındaki yapılar bütünüyle söner: soluk hâlde de çizilselerdi her karede binlerce saydam yüzey işlenirdi. */
const DIM = 0;

/**
 * Bağlam: küçük ya da bağlı yapılara odaklanınca ait oldukları organ yarı saydam görünür (ör. koroner
 * atardamarlar kalbin üstünde, böbrek damarları böbreklerle, diz bağları kemiklerle). Böylece yapı
 * boşlukta asılı durmaz. Değer: bağlam organının saydamlığı.
 */
const CONTEXT: Record<string, [string, number][]> = {
  'coronary-arteries': [['heart', 0.45]],
  'pulmonary-vessels': [['heart', 0.4], ['lungs', 0.12]],
  aorta: [['heart', 0.4]],
  'carotid-arteries': [['aorta', 0.5]],
  'renal-vessels': [['kidneys', 0.4], ['aorta', 0.4], ['veins', 0.25]],
  'abdominal-vessels': [['aorta', 0.5]],
  adrenals: [['kidneys', 0.35]],
  'urinary-tract': [['kidneys', 0.4]],
  'eye-vessels': [['eyes', 0.22]],
  knee: [['bones', 0.4]],
  gallbladder: [['liver', 0.3]],
  pancreas: [['small-intestine', 0.15], ['spleen', 0.3]],
  thyroid: [['airways', 0.35]],
  tonsils: [['airways', 0.3]],
};
/**
 * Derindeki küçük yapılara odaklanınca kamera onları saran organın içine girer: saran organ (beyin)
 * hiç çizilmez, yoksa soluk katmanları ekranı sis gibi kaplar.
 */
const ENCLOSING: Record<string, string[]> = {
  pituitary: ['brain'],
  hypothalamus: ['brain'],
  pineal: ['brain'],
  ear: ['brain'],
};
function enclosed(focus: Set<string> | null, structure: string): boolean {
  if (!focus) return false;
  for (const f of focus) if (ENCLOSING[f]?.includes(structure)) return true;
  return false;
}
function contextOpacity(focus: Set<string> | null, structure: string): number {
  if (!focus) return 0;
  let o = 0;
  for (const f of focus) for (const [s, v] of CONTEXT[f] ?? []) if (s === structure) o = Math.max(o, v);
  return o;
}

interface Visual {
  mat: MeshPhysicalMaterial;
  opacity: number;
  targetOpacity: number;
  emissive: number;
  targetEmissive: number;
  mesh: RefObject<Mesh | null>;
  /** 0: nabız yok; 1–3: sapma derecesi (hız ve derinlik artar). */
  pulse: number;
}

/** Birleşik çizilebilen parça kümesi: üyeler şu an aynı görünüyorsa birleşik ağ, değilse tek tek üyeler çizilir. */
interface Batch {
  proxy: string;
  members: string[];
  /** Hedef görünümleri aynı mı (seçili / üzerine gelinen parça yok). */
  uniform: boolean;
}

/** Üyelerin o anki görünümü birbirinin aynıysa birleşik ağa geçer (görüntü sıçramaz). */
function applyBatch(b: Batch, visuals: Map<string, Visual>) {
  const proxy = visuals.get(b.proxy);
  const first = visuals.get(b.members[0]!);
  if (!proxy || !first) return;
  let same = b.uniform;
  for (let i = 1; same && i < b.members.length; i++) {
    const v = visuals.get(b.members[i]!);
    same = !!v && Math.abs(v.opacity - first.opacity) < 0.004 && Math.abs(v.emissive - first.emissive) < 0.01;
  }
  if (same) {
    proxy.opacity = first.opacity;
    proxy.emissive = first.emissive;
  }
  proxy.mesh.current?.layers.set(same ? 0 : 31);
  for (const id of b.members) visuals.get(id)?.mesh.current?.layers.set(same ? MERGED_LAYER : 0);
}

function Animator({ visuals, batches, skin, skinTarget, reducedMotion }: { visuals: RefObject<Map<string, Visual>>; batches: RefObject<Batch[]>; skin: RefObject<ShaderMaterial | null>; skinTarget: number; reducedMotion: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const raycaster = useThree((s) => s.raycaster);
  useFrame(({ clock }, dt) => {
    const k = reducedMotion ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 7);
    const out = reducedMotion ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 15);
    const t = clock.getElapsedTime();
    for (const b of batches.current) applyBatch(b, visuals.current);
    let busy = false;
    for (const v of visuals.current.values()) {
      if (Math.abs(v.opacity - v.targetOpacity) > 0.002) {
        // Sönüp gidecek yapılar çabuk kalkar: saydam çizim en pahalı olanıdır
        v.opacity += (v.targetOpacity - v.opacity) * (v.targetOpacity < 0.01 ? out : k);
        if (v.targetOpacity < 0.01 && v.opacity < 0.05) v.opacity = v.targetOpacity;
        busy = true;
      } else v.opacity = v.targetOpacity;
      const transparent = v.opacity < 0.995;
      if (v.mat.transparent !== transparent) {
        v.mat.transparent = transparent;
        // Gölgelendirici yeniden derlenmez: saydamlık her zaman çıktıya yazılır (bkz. surface.ts)
        v.mat.depthWrite = !transparent;
      }
      v.mat.opacity = v.opacity;
      if (v.pulse > 0 && !reducedMotion) {
        const depth = 0.22 + 0.13 * v.pulse;
        v.mat.emissiveIntensity = v.targetEmissive * (1 - depth + depth * (0.5 + 0.5 * Math.sin(t * (1.6 + 0.9 * v.pulse))));
        busy = true;
      } else if (Math.abs(v.emissive - v.targetEmissive) > 0.003) {
        v.emissive += (v.targetEmissive - v.emissive) * k;
        v.mat.emissiveIntensity = v.emissive;
        busy = true;
      } else {
        v.emissive = v.targetEmissive;
        v.mat.emissiveIntensity = v.emissive;
      }
      // Tamamen sönük parçaları çizme (performans)
      v.mat.visible = v.opacity > 0.01;
    }
    const s = skin.current;
    if (s) {
      const u = s.uniforms.uOpacity!;
      if (Math.abs(u.value - skinTarget) > 0.002) {
        u.value += (skinTarget - u.value) * k;
        busy = true;
      }
    }
    if (busy) invalidate();
  });
  useEffect(() => invalidate());
  // Tekil parçalar birleşik çizilirken de dokunulabilsin
  useEffect(() => raycaster.layers.enable(MERGED_LAYER), [raycaster]);
  return null;
}

const SHAPES: Record<SchematicShape, () => BufferGeometry> = {
  sphere: () => new SphereGeometry(1, 24, 16),
  cone: () => new ConeGeometry(1, 1.4, 4),
  torus: () => new TorusGeometry(1, 0.12, 8, 32),
  cylinder: () => new CylinderGeometry(1, 1, 1, 16, 1, true),
  disc: () => new CylinderGeometry(1, 1, 1, 24),
  spiral: () => {
    // Koklea: 2,5 tur daralan sarmal
    const pts: Vector3[] = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const a = t * Math.PI * 5;
      const r = 1 - 0.7 * t;
      pts.push(new Vector3(Math.cos(a) * r, t * 0.9 - 0.45, Math.sin(a) * r));
    }
    return new TubeGeometry(new CatmullRomCurve3(pts), 90, 0.18, 8, false);
  },
};
const shapeCache = new Map<SchematicShape, BufferGeometry>();
const shapeGeometry = (s: SchematicShape) => {
  let g = shapeCache.get(s);
  if (!g) {
    g = SHAPES[s]();
    shapeCache.set(s, g);
  }
  return g;
};

interface PartViewProps {
  part: AnyPart;
  /** Birleşik ağ: yalnız çizilir; dokunma ve etiketler tekil parçalardadır. */
  proxy?: boolean;
  /** Dışarı çekilen organın kayması. */
  shift?: [number, number, number] | null;
  clip: Plane | null;
  visible: boolean;
  color: string;
  /** Gerçekçi yüzey türü ve ayrıntı (gürültü) açık mı. */
  surface: Surface;
  detail: boolean;
  /** Kesit yüzü rengi (kesit açıkken içte görünen yüzler). */
  cut: string;
  targetOpacity: number;
  emissiveColor: string | null;
  emissive: number;
  pulse: number;
  pickable: boolean;
  visuals: RefObject<Map<string, Visual>>;
  onPick: BodySceneProps['onPick'];
  onHover: BodySceneProps['onHover'];
}

const PartView = memo(function PartView({ part, proxy, shift, clip, visible, color, surface, detail, cut, targetOpacity, emissiveColor, emissive, pulse, pickable, visuals, onPick, onHover }: PartViewProps) {
  const invalidate = useThree((s) => s.invalidate);
  const meshRef = useRef<Mesh>(null);
  const material = useMemo(() => new MeshPhysicalMaterial({ roughness: 0.46, metalness: 0, envMapIntensity: 1 }), []);

  useEffect(() => {
    applySurface(material, surface, detail);
    invalidate();
  }, [material, surface, detail, invalidate]);
  useEffect(() => {
    setCutColor(material, cut);
    invalidate();
  }, [material, cut, invalidate]);

  useEffect(() => {
    // Kesit: düzlemin önü kesilir; iç yüzler de çizilir ki organın içi görünsün.
    material.clippingPlanes = clip ? [clip] : null;
    material.side = clip ? DoubleSide : FrontSide;
    material.needsUpdate = true;
    invalidate();
  }, [material, clip, invalidate]);

  useEffect(() => {
    const v: Visual = { mat: material, opacity: targetOpacity, targetOpacity, emissive: 0, targetEmissive: 0, pulse: 0, mesh: meshRef };
    const registry = visuals.current;
    registry.set(part.id, v);
    return () => {
      registry.delete(part.id);
      material.dispose();
    };
    // Yalnızca ilk kurulum; hedefler aşağıdaki efektte güncellenir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [material, part.id, visuals]);

  useEffect(() => {
    const v = visuals.current.get(part.id);
    material.color.set(color);
    material.emissive.set(emissiveColor ?? '#000000');
    if (v) {
      v.targetOpacity = targetOpacity;
      v.targetEmissive = emissiveColor ? emissive : 0;
      v.pulse = pulse;
    }
    invalidate();
  }, [material, color, emissiveColor, emissive, pulse, targetOpacity, part.id, visuals, invalidate]);

  const info: PickInfo = { structure: part.structure, label: part.label, partId: part.id, element: 'element' in part ? part.element : null };
  // Etiketler (LabelAnchors) parçayı bu anahtarla tanır; vücut parçaları yerinden oynamaz. Tek ağ hâlindeki
  // organda (mide…) anahtar, noktanın bulunduğu bölgeyi de taşır.
  const { structure: sid, box } = part;
  const kh = useMemo(() => {
    if (part.label || !REGIONS[sid]) return `part:${sid}|${part.label ?? ''}`;
    return (_i: number | undefined, p: Vector3) => `part:${sid}|${regionAt(sid, box, shift ? p.clone().sub(new Vector3(...shift)) : p) ?? ''}`;
  }, [part.label, sid, box, shift]);
  if (proxy && 'geometry' in part) return <mesh ref={meshRef} userData={PROXY} material={material} visible={visible} raycast={noRaycast} geometry={part.geometry} matrixAutoUpdate={false} matrix={part.matrix} />;
  const common = {
    ref: meshRef,
    userData: { kh, still: true },
    material,
    visible,
    raycast: pickable && visible ? Mesh.prototype.raycast : noRaycast,
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (e.delta > 8) return; // sürükleme (döndürme) tıklama sayılmaz
      e.stopPropagation();
      onPick({ ...info, point: [e.point.x, e.point.y, e.point.z] });
    },
    onPointerMove: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      onHover({ ...info, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
    },
    onPointerOut: () => onHover(null),
  };

  if ('geometry' in part) {
    return <mesh {...common} geometry={part.geometry} matrixAutoUpdate={false} matrix={part.matrix} />;
  }
  return <mesh {...common} geometry={shapeGeometry(part.shape)} position={part.position} scale={part.scale} rotation={part.rotation ?? [0, 0, 0]} />;
});

function makeSkinXray(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uColor: { value: new Color('#9cc8ff') }, uOpacity: { value: 0.5 } },
    // Kesit düzlemi deriyi de kessin diye three.js kırpma parçaları eklenir.
    clipping: true,
    vertexShader: /* glsl */ `
      #include <clipping_planes_pars_vertex>
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <clipping_planes_pars_fragment>
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        #include <clipping_planes_fragment>
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        f = pow(f, 2.3);
        gl_FragColor = vec4(uColor, f * uOpacity + 0.018 * uOpacity);
      }`,
    transparent: true,
    depthWrite: false,
    side: FrontSide,
  });
}

function SkinView({ part, mode, xrayRef, clip, theme, real }: { part: ModelPart; mode: SkinMode; xrayRef: RefObject<ShaderMaterial | null>; clip: Plane | null; theme: 'light' | 'dark'; real: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const xray = useMemo(makeSkinXray, []);
  const solid = useMemo(() => new MeshStandardMaterial({ color: colorFor('skin', null), roughness: 0.72, metalness: 0 }), []);
  useEffect(() => {
    // Açık temada röntgen derisi koyu mavi çizgi, koyu temada açık mavi parıltı
    // Gerçekçi görünümde koyu temada hologram mavisi (uygulamanın görsel kimliği)
    xray.uniforms.uColor!.value.set(theme === 'light' ? '#2f5f9e' : real ? '#58b4ff' : '#9cc8ff');
    solid.color.set(colorFor('skin', null, real ? 'real' : 'atlas'));
    for (const m of [xray, solid]) {
      m.clippingPlanes = clip ? [clip] : null;
      m.needsUpdate = true;
    }
    solid.side = clip ? DoubleSide : FrontSide;
    invalidate();
  }, [xray, solid, clip, theme, real, invalidate]);
  useEffect(() => {
    xrayRef.current = xray;
    return () => {
      xrayRef.current = null;
      xray.dispose();
      solid.dispose();
    };
  }, [xray, solid, xrayRef]);
  useEffect(() => invalidate(), [mode, invalidate]);
  return (
    <mesh
      geometry={part.geometry}
      matrixAutoUpdate={false}
      matrix={part.matrix}
      material={mode === 'solid' ? solid : xray}
      visible={mode !== 'hidden'}
      renderOrder={mode === 'xray' ? 10 : 0}
      raycast={noRaycast}
    />
  );
}

/**
 * Vücut sahnesine özel ışıklar (yalnız vücut görünürken etkili): önden sıcak ana ışık, arkadan soğuk
 * mavi kenar ışıkları. Islak doku yüzeylerinde parlama ve hacim hissi verir.
 */
function BodyLights({ theme, real }: { theme: 'light' | 'dark'; real: boolean }) {
  if (!real) return null;
  const dark = theme === 'dark';
  return (
    <>
      <hemisphereLight args={[dark ? '#9fc4ff' : '#dfe9ff', '#1a0808', dark ? 0.22 : 0.3]} />
      <directionalLight position={[1.2, 1.6, 2.2]} intensity={dark ? 1.05 : 0.95} color="#fff1e6" />
      <directionalLight position={[-1.6, 1.2, -2.2]} intensity={dark ? 1.7 : 0.9} color="#4fb6ff" />
      <directionalLight position={[1.8, -0.4, -1.8]} intensity={dark ? 1.1 : 0.6} color="#6a8cff" />
    </>
  );
}

const muteCache = new Map<string, string>();
/** Soluk yapılar: rengin doygunluğu alınır, arka plana doğru çekilir. */
function mutedColor(hex: string, theme: 'light' | 'dark'): string {
  const k = `${hex}|${theme}`;
  let out = muteCache.get(k);
  if (!out) {
    const c = new Color(hex);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    c.setHSL(hsl.h, hsl.s * 0.18, theme === 'light' ? Math.min(0.78, hsl.l + 0.2) : hsl.l * 0.8);
    out = `#${c.getHexString()}`;
    muteCache.set(k, out);
  }
  return out;
}

const proxyCache = new WeakMap<BufferGeometry, ModelPart>();
/** Birleşik ağın sahne parçası (kimliği sabit: her çizimde yeniden kurulmasın). */
function proxyPart(g: MergeGroup, geometry: BufferGeometry): ModelPart {
  let p = proxyCache.get(geometry);
  if (!p) {
    p = { ...g.parts[0]!, id: `birlesik:${g.key}`, element: null, geometry, matrix: IDENTITY };
    proxyCache.set(geometry, p);
  }
  return p;
}

export function BodyScene(props: BodySceneProps) {
  const { parts, schematic, visible, isVisible, highlights, focus, focusParts, partTint, dim = DIM, away, skinMode, accent, reducedMotion, onPick, onHover, hidden, isolate, innerView, clip, theme, partLevel, muted, detach, section } = props;
  const visuals = useRef(new Map<string, Visual>());
  const skinRef = useRef<ShaderMaterial | null>(null);
  const [hovered, setHovered] = useState<{ partId: string; structure: string; whole: boolean } | null>(null);
  const all: AnyPart[] = useMemo(() => [...parts.filter((p) => p.structure !== 'skin'), ...schematic], [parts, schematic]);
  const skin = parts.find((p) => p.structure === 'skin');
  // Yakın çekimde deri çizgileri organı örtmesin diye daha saydam
  const skinTarget = focus ? (theme === 'light' ? 0.16 : 0.12) : theme === 'light' ? 0.75 : 0.5;
  const { look, quality } = useLook();
  const real = look === 'real';

  // Geri çağrılar sabit kalır: seçim değişince yalnız görünümü değişen parçalar yeniden hesaplanır
  const cb = useRef({ onPick, onHover, partLevel });
  cb.current = { onPick, onHover, partLevel };
  const pick = useCallback((p: PickInfo) => cb.current.onPick(p), []);
  const hover = useCallback((info: PointerInfo | null) => {
    const { onHover: report, partLevel: level } = cb.current;
    setHovered((h) => ((h?.partId ?? null) === (info?.partId ?? null) ? h : info ? { partId: info.partId, structure: info.structure, whole: !info.label || info.structure !== level } : null));
    report(info);
  }, []);

  /** Parçanın seçime bağlı olmayan görünümü. */
  const looks = useMemo(() => {
    const m = new Map<string, { color: string; surface: Surface; cut: string; inner: boolean }>();
    for (const p of all) {
      const el = 'element' in p ? p.element : null;
      // Paket damarlarında atardamar / toplardamar rengi kaynak adından
      const base0 = el && /(arter|vein|sinus|arch|trunk|branch)/i.test(el.en) ? colorFor(p.structure, el.en.toLowerCase(), look) : colorFor(p.structure, p.label, look);
      const color = 'adapted' in p && p.adapted ? adaptedColor(base0) : base0;
      m.set(p.id, { color, surface: surfaceFor(p.structure, el ? el.en.toLowerCase() : p.label), cut: cutColor(p.structure, p.label, color), inner: p.label ? (partDef(p.structure, p.label)?.inner ?? false) : false });
    }
    return m;
  }, [all, look]);
  const groups = useMemo(
    () =>
      mergeGroups(
        parts.filter((p) => p.structure !== 'skin'),
        (p) => {
          const l = looks.get(p.id)!;
          return `${p.structure}|${l.color}|${l.surface}|${l.cut}|${l.inner}|${PART_OPACITY[`${p.structure}|${p.label ?? ''}`] ?? ''}`;
        },
      ),
    [parts, looks],
  );
  const merged = useMerged(groups);
  const batches = useRef<Batch[]>([]);

  const viewOf = (p: AnyPart) => {
    const l = looks.get(p.id)!;
    const h = highlights.get(p.structure);
    const inFocus = !focus || focus.has(p.structure) || companionInFocus(focus, p.structure);
    const partFocused = focusParts ? focusParts.has(p.id) : true;
    const base = PART_OPACITY[`${p.structure}|${p.label ?? ''}`] ?? (section ? 1 : (TRANSLUCENT[p.structure] ?? 1));
    const inner = l.inner;
    // İç anatomi: odaktaki organın dış bölümleri saydamlaşır
    const innerDim = innerView && inFocus && focus && !inner && !focusParts ? Math.min(base, 0.14) : base;
    const isMuted = !!muted && muted.has(p.structure) && !h;
    // Kesit görünümünde organ dolu kalır; basamağın bölümü yalnız ışıkla vurgulanır.
    // Odak dışı: bağlam organı yarı saydam, diğerleri çizilmez.
    // Kesitte organ tek başına (bağlam organları kesit görüntüsünü kaplamasın)
    const ctx = inFocus || section ? 0 : contextOpacity(focus, p.structure);
    const outOfFocus = ctx > 0 ? (inner ? 0 : Math.min(base, ctx)) : isolate || inner || enclosed(focus, p.structure) ? 0 : dim;
    const focused = !inFocus ? outOfFocus : away?.has(p.id) ? 0 : focusParts && !partFocused && !section ? Math.min(base, 0.18) : innerDim;
    const isHovered = !!hovered && (hovered.whole ? hovered.structure === p.structure : hovered.partId === p.id);
    // Soluk yapı üzerine gelinince biraz belirginleşir (tıklanabileceği anlaşılsın)
    const tinted = !!partTint && !!focusParts?.has(p.id);
    const targetOpacity = tinted ? Math.max(focused, 0.85) : isMuted ? Math.min(focused, isHovered ? 0.55 : focus ? 0.4 : theme === 'light' ? 0.2 : 0.13) : focused;
    return {
      clip,
      visible: !hidden.has(p.structure) && (isVisible(p.structure) || (!!focus && focus.has(p.structure)) || ctx > 0) && !(isolate && !inFocus && ctx === 0),
      color: tinted ? partTint : isMuted && !isHovered ? mutedColor(l.color, theme) : l.color,
      surface: real && !tinted ? l.surface : ('organ' as const),
      cut: l.cut,
      detail: real && quality === 'high',
      targetOpacity,
      emissiveColor: h ? highlightColor(h.status, h.score) : (focusParts?.has(p.id) ?? false) || isHovered ? accent : null,
      emissive: h && section ? (focusParts?.has(p.id) ? 0.3 : 0.06) : h ? (isHovered ? 1.25 : 0.45 + 0.22 * h.score) : isHovered ? 0.28 : 0.35,
      pulse: h && inFocus && !section ? h.score : 0,
      pickable: inFocus && visible && targetOpacity > 0.1,
    };
  };
  const views = new Map(all.map((p) => [p.id, viewOf(p)] as const));
  const sameView = (g: MergeGroup) => {
    if (detach?.structure === g.parts[0]!.structure) return false;
    const a = views.get(g.parts[0]!.id)!;
    return g.parts.every((p) => {
      const b = views.get(p.id)!;
      return a.visible === b.visible && a.color === b.color && a.targetOpacity === b.targetOpacity && a.emissiveColor === b.emissiveColor && a.emissive === b.emissive && a.pulse === b.pulse;
    });
  };
  const proxies = groups.flatMap((g) => {
    const geometry = merged.get(g.key);
    return geometry ? [{ g, uniform: sameView(g), part: proxyPart(g, geometry) }] : [];
  });
  const nextBatches = proxies.map(({ g, uniform, part }) => ({ proxy: part.id, members: g.parts.map((p) => p.id), uniform }));
  useEffect(() => {
    // Artık birleşik çizilmeyen üyeler yeniden tek tek görünür
    const kept = new Set(nextBatches.map((b) => b.proxy));
    for (const b of batches.current) if (!kept.has(b.proxy)) for (const id of b.members) visuals.current.get(id)?.mesh.current?.layers.set(0);
    batches.current = nextBatches;
  });

  return (
    <group visible={visible} dispose={null}>
      {all.map((p) => {
        const out = detach?.structure === p.structure ? detach.offset : null;
        const view = <PartView key={p.id} part={p} shift={out} {...views.get(p.id)!} visuals={visuals} onPick={pick} onHover={hover} />;
        return out ? (
          <group key={p.id} position={out}>
            {view}
          </group>
        ) : (
          view
        );
      })}
      {proxies.map(({ g, part }) => (
        <PartView key={part.id} part={part} proxy {...views.get(g.parts[0]!.id)!} visuals={visuals} onPick={pick} onHover={hover} />
      ))}
      <BodyLights theme={theme} real={real} />
      {skin && !hidden.has('skin') && !(isolate && focus) && <SkinView part={skin} mode={skinMode} xrayRef={skinRef} clip={clip} theme={theme} real={real} />}
      <Animator visuals={visuals} batches={batches} skin={skinRef} skinTarget={skinTarget} reducedMotion={reducedMotion} />
    </group>
  );
}
