import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { Color, DoubleSide, FrontSide, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, type Plane, ShaderMaterial, SphereGeometry, ConeGeometry, TorusGeometry, CylinderGeometry, TubeGeometry, CatmullRomCurve3, Vector3, type BufferGeometry } from 'three';
import { partDef } from '@kh/catalog';
import type { ModelPart, PartElement } from './models';
import { PART_OPACITY, TRANSLUCENT, adaptedColor, colorFor, highlightColor } from './palette';
import type { StructureHighlight } from './highlight';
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
const DIM = 0.04;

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
  /** 0: nabız yok; 1–3: sapma derecesi (hız ve derinlik artar). */
  pulse: number;
}

function Animator({ visuals, skin, skinTarget, reducedMotion }: { visuals: RefObject<Map<string, Visual>>; skin: RefObject<ShaderMaterial | null>; skinTarget: number; reducedMotion: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useFrame(({ clock }, dt) => {
    const k = reducedMotion ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 7);
    const t = clock.getElapsedTime();
    let busy = false;
    for (const v of visuals.current.values()) {
      if (Math.abs(v.opacity - v.targetOpacity) > 0.002) {
        v.opacity += (v.targetOpacity - v.opacity) * k;
        busy = true;
      } else v.opacity = v.targetOpacity;
      const transparent = v.opacity < 0.995;
      if (v.mat.transparent !== transparent) {
        v.mat.transparent = transparent;
        v.mat.depthWrite = !transparent;
        v.mat.needsUpdate = true;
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

function PartView({ part, shift, clip, visible, color, surface, detail, cut, targetOpacity, emissiveColor, emissive, pulse, pickable, visuals, onPick, onHover }: PartViewProps) {
  const invalidate = useThree((s) => s.invalidate);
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
    const v: Visual = { mat: material, opacity: targetOpacity, targetOpacity, emissive: 0, targetEmissive: 0, pulse: 0 };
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
  const common = {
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
}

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

export function BodyScene(props: BodySceneProps) {
  const { parts, schematic, visible, isVisible, highlights, focus, focusParts, away, skinMode, accent, reducedMotion, onPick, onHover, hidden, isolate, innerView, clip, theme, partLevel, muted, detach, section } = props;
  const visuals = useRef(new Map<string, Visual>());
  const skinRef = useRef<ShaderMaterial | null>(null);
  const [hovered, setHovered] = useState<{ partId: string; structure: string; whole: boolean } | null>(null);
  const all: AnyPart[] = useMemo(() => [...parts.filter((p) => p.structure !== 'skin'), ...schematic], [parts, schematic]);
  const skin = parts.find((p) => p.structure === 'skin');
  // Yakın çekimde deri çizgileri organı örtmesin diye daha saydam
  const skinTarget = focus ? (theme === 'light' ? 0.16 : 0.12) : theme === 'light' ? 0.75 : 0.5;
  const { look, quality } = useLook();
  const real = look === 'real';

  return (
    <group visible={visible} dispose={null}>
      {all.map((p) => {
        const h = highlights.get(p.structure);
        const inFocus = !focus || focus.has(p.structure) || companionInFocus(focus, p.structure);
        const partFocused = focusParts ? focusParts.has(p.id) : true;
        const key = `${p.structure}|${p.label ?? ''}`;
        const base = PART_OPACITY[key] ?? (section ? 1 : (TRANSLUCENT[p.structure] ?? 1));
        const inner = p.label ? (partDef(p.structure, p.label)?.inner ?? false) : false;
        // İç anatomi: odaktaki organın dış bölümleri saydamlaşır
        const innerDim = innerView && inFocus && focus && !inner && !focusParts ? Math.min(base, 0.14) : base;
        const isMuted = !!muted && muted.has(p.structure) && !h;
        // Kesit görünümünde organ dolu kalır; basamağın bölümü yalnız ışıkla vurgulanır.
        // Odak dışı: bağlam organı yarı saydam; diğerleri çok soluk. Odak dışındaki organların iç bölümleri
        // (beyaz cevher, karıncıklar, kapaklar…) hiç çizilmez: üst üste binen soluk katmanlar sis yapmasın.
        // Kesitte organ tek başına (bağlam organları kesit görüntüsünü kaplamasın)
        const ctx = inFocus || section ? 0 : contextOpacity(focus, p.structure);
        const outOfFocus = ctx > 0 ? (inner ? 0 : Math.min(base, ctx)) : isolate || inner || enclosed(focus, p.structure) ? 0 : DIM;
        const focused = !inFocus ? outOfFocus : away?.has(p.id) ? 0 : focusParts && !partFocused && !section ? Math.min(base, 0.18) : innerDim;
        const isHovered = !!hovered && (hovered.whole ? hovered.structure === p.structure : hovered.partId === p.id);
        // Soluk yapı üzerine gelinince biraz belirginleşir (tıklanabileceği anlaşılsın)
        const targetOpacity = isMuted ? Math.min(focused, isHovered ? 0.55 : focus ? 0.4 : theme === 'light' ? 0.2 : 0.13) : focused;
        const emissiveColor = h ? highlightColor(h.status, h.score) : (focusParts?.has(p.id) ?? false) || isHovered ? accent : null;
        // Paket damarlarında atardamar / toplardamar rengi kaynak adından
        const el = 'element' in p ? p.element : null;
        const base0 = el && /(arter|vein|sinus|arch|trunk|branch)/i.test(el.en) ? colorFor(p.structure, el.en.toLowerCase(), look) : colorFor(p.structure, p.label, look);
        const surface = surfaceFor(p.structure, el ? el.en.toLowerCase() : p.label);
        const baseColor = 'adapted' in p && p.adapted ? adaptedColor(base0) : base0;
        const shown = !hidden.has(p.structure) && (isVisible(p.structure) || (!!focus && focus.has(p.structure)) || ctx > 0) && !(isolate && !inFocus && ctx === 0);
        const view = (
          <PartView
            key={p.id}
            part={p}
            shift={detach && detach.structure === p.structure ? detach.offset : null}
            clip={clip}
            visible={shown}
            color={isMuted && !isHovered ? mutedColor(baseColor, theme) : baseColor}
            surface={real ? surface : 'organ'}
            cut={cutColor(p.structure, p.label, baseColor)}
            detail={real && quality === 'high'}
            targetOpacity={targetOpacity}
            emissiveColor={emissiveColor}
            emissive={h && section ? (focusParts?.has(p.id) ? 0.3 : 0.06) : h ? (isHovered ? 1.25 : 0.45 + 0.22 * h.score) : isHovered ? 0.28 : 0.35}
            pulse={h && inFocus && !section ? h.score : 0}
            pickable={inFocus && visible && targetOpacity > 0.1}
            visuals={visuals}
            onPick={onPick}
            onHover={(info) => {
              const id = info?.partId ?? null;
              if ((hovered?.partId ?? null) !== id) setHovered(info ? { partId: info.partId, structure: info.structure, whole: !info.label || info.structure !== partLevel } : null);
              onHover(info);
            }}
          />
        );
        return detach && detach.structure === p.structure ? (
          <group key={p.id} position={detach.offset}>
            {view}
          </group>
        ) : (
          view
        );
      })}
      <BodyLights theme={theme} real={real} />
      {skin && !hidden.has('skin') && !(isolate && focus) && <SkinView part={skin} mode={skinMode} xrayRef={skinRef} clip={clip} theme={theme} real={real} />}
      <Animator visuals={visuals} skin={skinRef} skinTarget={skinTarget} reducedMotion={reducedMotion} />
    </group>
  );
}
