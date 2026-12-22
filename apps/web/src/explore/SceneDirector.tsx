import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  ClampToEdgeWrapping,
  Color,
  FramebufferTexture,
  LinearFilter,
  type Mesh,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  Scene as ThreeScene,
  Mesh as ThreeMesh,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';

/**
 * Sahne yönetmeni: vücut ↔ organın içi ↔ doku ↔ hücre geçişlerini "mercek" ile yapar.
 *
 *   derine   Kamera organa yaklaşır (approach). Son görüntü dokuya alınır; büyüyüp bulanıklaşır (cover).
 *            Sahne bu görüntünün arkasında değişir (hold): ekran hiç kararmaz. Sonra ortada bir mercek açılır,
 *            içinde bir alttaki seviye canlı görünür; mercek büyüyerek ekranı kaplar (reveal).
 *   yukarı   Bunun tersi: içeride olunan görüntü merceğe sığar, mercek küçülürken çevrede üst seviye belirir.
 *
 * "Hareketi azalt" açıksa mercek yerine kısa bir geçiş (eski görüntü solar) kullanılır.
 * Evre adları (approach → cover → hold → reveal → idle) uçtan uca testlerin ve arayüzün dayandığı sözleşmedir.
 */

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
  }`;

/**
 * Görüntü, karışım kapalı çizilir (NoBlending): tuval saydam olduğundan arkadaki CSS arka planı da
 * eski görüntüyle birlikte korunur; geçişin başında ve sonunda renk sıçraması olmaz.
 * Merceğin canlı sahneyi gösteren kısmı `discard` ile boş bırakılır.
 */
const FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uSharp;
  uniform sampler2D uSoft;
  /** Merceğin yarıçapı (kısa kenarın yarısı = 1); 0: kapalı. */
  uniform float uRadius;
  /** 1: içerisi canlı sahne (derine), 0: içerisi eski görüntü (yukarı). */
  uniform float uLiveInside;
  uniform float uBlur;
  uniform float uZoom;
  uniform float uDark;
  uniform float uFade;
  uniform float uSpin;
  uniform vec2 uOrigin;
  uniform vec2 uCenter;
  uniform vec2 uSize;
  uniform vec3 uColor;
  uniform vec3 uBase;
  varying vec2 vUv;

  vec4 oldImage(vec2 uv, float blur) {
    vec2 c = uOrigin * 0.5 + 0.5;
    vec2 p = c + (uv - c) / uZoom;
    vec4 s = mix(texture2D(uSharp, p), texture2D(uSoft, p), blur);
    if (uZoom >= 0.999) return s;
    // Küçülen görüntünün dışı: kenar pikselleri çizgi çizgi uzamasın, zemine karışsın
    vec2 q = abs(p - 0.5);
    float edge = 0.1 * min(1.0, (1.0 - uZoom) * 4.0);
    return mix(vec4(uBase, 1.0), s, 1.0 - smoothstep(0.5 - edge, 0.5, max(q.x, q.y)));
  }

  void main() {
    // Hareketi azalt: eski görüntü noktalı bir desenle söner (karışım kapalı olduğundan taramalı).
    if (uFade >= 0.0) {
      float g = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
      if (g < uFade) discard;
      gl_FragColor = oldImage(vUv, 0.0);
      return;
    }
    vec2 px = (vUv - uCenter) * uSize;
    float unit = min(uSize.x, uSize.y) * 0.5;
    float d = length(px) / unit;
    float w = 1.5 / unit;                       // çizgi yarı kalınlığı (piksel)
    float r = uRadius;
    bool inside = d < r;
    if (inside && uLiveInside > 0.5) discard;
    if (!inside && uLiveInside < 0.5 && d > r + 0.24) discard;

    vec4 img = uLiveInside > 0.5 ? oldImage(vUv, uBlur) : oldImage(vUv, inside ? 0.0 : 1.0);
    if (!inside || uLiveInside > 0.5) img = mix(img, vec4(uBase, 1.0), uDark);

    if (r > 0.001) {
      float ring = smoothstep(w * 1.6, w * 0.5, abs(d - r));
      // Ölçek çentikleri: 72 kısa, her altıncısı uzun
      float a = atan(px.y, px.x) + uSpin;
      float k = a / 6.28318530718 * 72.0;
      float near = abs(fract(k + 0.5) - 0.5) / 72.0 * 6.28318530718 * d;
      float longer = step(abs(mod(floor(k + 0.5) + 0.5, 6.0) - 0.5), 0.25);
      float t0 = r + 0.045;
      float t1 = r + 0.075 + 0.05 * longer;
      float tick = smoothstep(w, w * 0.35, near) * step(t0, d) * step(d, t1) * (0.45 + 0.4 * longer);
      float glow = d > r ? exp(-(d - r) * 13.0) * 0.4 : 0.0;
      if (uLiveInside < 0.5 && !inside) {
        // Yukarı çıkarken merceğin dışı canlı sahnedir: yalnız çember ve çentikler çizilir.
        float s = max(ring, tick);
        if (s < 0.35) discard;
        gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.35), 1.0);
        return;
      }
      vec3 line = mix(uColor, vec3(1.0), 0.45);
      img = vec4(mix(img.rgb + uColor * glow * max(img.a, 0.6), line, max(ring, tick)), max(img.a, max(glow, max(ring, tick))));
    }
    gl_FragColor = img;
  }`;

/** Eski görüntüyü küçültüp bulanıklaştıran geçiş (ayrık Gauss). */
const BLUR = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform vec2 uStep;
  varying vec2 vUv;
  void main() {
    vec4 s = texture2D(uTex, vUv) * 0.227027;
    s += (texture2D(uTex, vUv + uStep * 1.3846) + texture2D(uTex, vUv - uStep * 1.3846)) * 0.316216;
    s += (texture2D(uTex, vUv + uStep * 3.2308) + texture2D(uTex, vUv - uStep * 3.2308)) * 0.070270;
    gl_FragColor = s;
  }`;

/** Eski sahnenin son görüntüsü: keskin (tam boy) ve bulanık (sekizde bir boy) kopya. */
class Snapshot {
  sharp: FramebufferTexture | null = null;
  readonly a = new WebGLRenderTarget(8, 8, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
  readonly b = new WebGLRenderTarget(8, 8, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
  private readonly cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly scene = new ThreeScene();
  private readonly geo = new PlaneGeometry(1, 1);
  private readonly mat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: BLUR, uniforms: { uTex: { value: null }, uStep: { value: new Vector2() } }, blending: NoBlending, depthTest: false, depthWrite: false });
  private readonly size = new Vector2();

  constructor() {
    const m = new ThreeMesh(this.geo, this.mat);
    m.frustumCulled = false;
    this.scene.add(m);
  }

  /** Çerçeve belleğindeki (az önce çizilmiş) görüntüyü alır. */
  take(gl: WebGLRenderer) {
    gl.getDrawingBufferSize(this.size);
    const { x: w, y: h } = this.size;
    if (!this.sharp || this.sharp.image.width !== w || this.sharp.image.height !== h) {
      this.sharp?.dispose();
      this.sharp = new FramebufferTexture(w, h);
      this.sharp.minFilter = LinearFilter;
      this.sharp.magFilter = LinearFilter;
      this.sharp.wrapS = this.sharp.wrapT = ClampToEdgeWrapping;
      this.a.setSize(Math.max(1, w >> 3), Math.max(1, h >> 3));
      this.b.setSize(Math.max(1, w >> 3), Math.max(1, h >> 3));
    }
    gl.copyFramebufferToTexture(this.sharp);
    const prev = gl.getRenderTarget();
    const step = this.mat.uniforms.uStep!.value as Vector2;
    const pass = (from: WebGLRenderTarget | null, to: WebGLRenderTarget, dx: number, dy: number) => {
      this.mat.uniforms.uTex!.value = from ? from.texture : this.sharp;
      step.set(dx / to.width, dy / to.height);
      gl.setRenderTarget(to);
      gl.render(this.scene, this.cam);
    };
    pass(null, this.a, 0.6, 0.6);
    for (let i = 0; i < 3; i++) {
      pass(this.a, this.b, 1 + i * 0.6, 0);
      pass(this.b, this.a, 0, 1 + i * 0.6);
    }
    gl.setRenderTarget(prev);
  }

  dispose() {
    this.sharp?.dispose();
    this.a.dispose();
    this.b.dispose();
    this.geo.dispose();
    this.mat.dispose();
  }
}

interface Props {
  /** Gösterilmesi istenen sahne anahtarı. */
  target: string;
  color: string;
  /** Yaklaşmanın yöneldiği nokta (NDC, -1..1). */
  origin: [number, number];
  /** Merceğin merkezi (0..1; y yukarı): panelin kapatmadığı alanın ortası. */
  center?: [number, number];
  /** 'in': derine (mercek açılır), 'out': yukarı (mercek kapanır). */
  dir?: 'in' | 'out';
  theme?: 'light' | 'dark';
  reducedMotion: boolean;
  /** Görüntü alınmadan önce kameranın yaklaşması için beklenen süre (saniye; geçiş başladığı anda okunur). */
  delay?: number;
  /** Sahne değişirken çağrılır (eski görüntü ekranı kaplıyor). */
  onSwap: (key: string) => void;
  /** Geçiş evresi değişince (uçtan uca testler ve erişilebilirlik için). */
  onPhase?: (phase: Phase) => void;
  /** Geçişin bütünündeki ilerleme (0–1; her karede, yeniden çizim tetiklemeden). */
  onProgress?: (u: number) => void;
  /** Yeni sahne çizilmeye hazır mı? Değilse eski görüntü biraz daha durur (mercek boş açılmaz). */
  ready?: boolean;
  children: (shown: string) => ReactNode;
}

export type Phase = 'idle' | 'approach' | 'cover' | 'hold' | 'reveal';

const smooth = (x: number) => {
  const u = Math.max(0, Math.min(1, x));
  return u * u * (3 - 2 * u);
};

/** Merceğin yarıçapı (kısa kenarın yarısı = 1): açılır, bir an durur, sonra ekranı kaplar. */
export function lensRadius(u: number, full: number): number {
  const rest = 0.72;
  if (u < 0.38) return rest * smooth(u / 0.38);
  if (u < 0.62) return rest + 0.05 * smooth((u - 0.38) / 0.24);
  const k = (u - 0.62) / 0.38;
  return rest + 0.05 + (full - rest - 0.05) * k * k;
}

export function SceneDirector({ target, color, origin, center = [0.5, 0.5], dir = 'in', theme = 'dark', reducedMotion, delay = 0, onSwap, onPhase, onProgress, ready = true, children }: Props) {
  const [shown, setShown] = useState(target);
  const phase = useRef<Phase>('idle');
  const progress = useRef(0);
  const hold = useRef(0);
  const meshRef = useRef<Mesh>(null);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const targetRef = useRef(target);
  targetRef.current = target;
  const latest = useRef({ delay, onPhase, onProgress, dir, center, ready });
  latest.current = { delay, onPhase, onProgress, dir, center, ready };
  const shownRef = useRef(shown);
  shownRef.current = shown;

  const geometry = useMemo(() => new PlaneGeometry(1, 1), []);
  const snapshot = useMemo(() => new Snapshot(), []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          uSharp: { value: null },
          uSoft: { value: null },
          uRadius: { value: 0 },
          uLiveInside: { value: 1 },
          uBlur: { value: 0 },
          uZoom: { value: 1 },
          uDark: { value: 0 },
          uFade: { value: -1 },
          uSpin: { value: 0 },
          uOrigin: { value: new Vector2() },
          uCenter: { value: new Vector2(0.5, 0.5) },
          uSize: { value: new Vector2(1, 1) },
          uColor: { value: new Color(color) },
          uBase: { value: new Color('#04070f') },
        },
        blending: NoBlending,
        // Saydam sırada en son çizilsin (renderOrder), derinliğe bakmasın.
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useEffect(
    () => () => {
      material.dispose();
      geometry.dispose();
      snapshot.dispose();
    },
    [material, geometry, snapshot],
  );

  useEffect(() => {
    if (target !== shownRef.current) invalidate();
  }, [target, invalidate]);

  const phaseStart = useRef(0);
  const run = useRef({ dir: 'in' as 'in' | 'out', approach: 0 });

  // İlerleme duvar saatine göre hesaplanır: yavaş cihazda kare hızı düşse de geçiş süresi aynı kalır.
  useFrame(({ gl, scene, camera }) => {
    const u = material.uniforms;
    const now = performance.now() / 1000;
    const coverTime = reducedMotion ? 0.12 : 0.55;
    const revealTime = reducedMotion ? 0.3 : run.current.dir === 'in' ? 1.7 : 1.0;
    const wanted = targetRef.current;
    const begin = (p: Phase) => {
      if (phase.current !== p) latest.current.onPhase?.(p);
      phase.current = p;
      phaseStart.current = now;
    };
    /** Ekrandaki eski sahnenin görüntüsünü al (yalnız sahne; geçiş katmanı kapalı). */
    const capture = () => {
      if (meshRef.current) meshRef.current.visible = false;
      gl.render(scene, camera);
      snapshot.take(gl);
      u.uSharp!.value = snapshot.sharp;
      u.uSoft!.value = snapshot.a.texture;
    };

    if (phase.current === 'idle') {
      if (wanted === shownRef.current) return;
      const wait = reducedMotion ? Math.min(0.15, latest.current.delay) : latest.current.delay;
      run.current = { dir: latest.current.dir, approach: wait };
      // Çıktı ham (sRGB) yazılır: görüntü zaten ekrandaki renklerdir.
      u.uColor!.value.set(color).convertLinearToSRGB();
      u.uBase!.value.set(theme === 'light' ? '#dfe7f0' : '#04070f').convertLinearToSRGB();
      if (run.current.dir === 'in') u.uOrigin!.value.set(origin[0], origin[1]);
      else u.uOrigin!.value.set(latest.current.center[0] * 2 - 1, latest.current.center[1] * 2 - 1);
      begin(wait > 0 ? 'approach' : 'cover');
      if (wait <= 0) capture();
    } else if (phase.current === 'approach') {
      // Eski sahne görünür; kamera yeni seviyeye doğru hareket ediyor.
      if (wanted === shownRef.current) {
        begin('idle');
        latest.current.onProgress?.(0);
        return;
      }
      if (now - phaseStart.current >= run.current.approach) {
        begin('cover');
        capture();
      }
    } else if (phase.current === 'reveal' && wanted !== shownRef.current) {
      // Açılırken yeni bir hedef geldi: o anki görüntüden yeniden başla.
      run.current = { dir: latest.current.dir, approach: 0 };
      begin('cover');
      capture();
    }
    const elapsed = now - phaseStart.current;
    if (phase.current === 'cover') {
      progress.current = Math.min(1, elapsed / coverTime);
      if (progress.current >= 1) {
        begin('hold');
        hold.current = 0;
        if (wanted !== shownRef.current) {
          setShown(wanted);
          onSwap(wanted);
        }
      }
    } else if (phase.current === 'hold') {
      // Yeni sahnenin yüklenip derlenmesi için birkaç kare bekle (eski görüntü ekranda durur).
      hold.current += 1;
      if (hold.current > 2 && elapsed > 0.12 && (latest.current.ready || elapsed > 8)) {
        begin('reveal');
        progress.current = 0;
      }
    } else if (phase.current === 'reveal') {
      progress.current = Math.min(1, elapsed / revealTime);
      if (progress.current >= 1) begin('idle');
    }

    const p = phase.current;
    const drawing = p === 'cover' || p === 'hold' || p === 'reveal';
    if (meshRef.current) meshRef.current.visible = drawing;
    if (p === 'idle') {
      progress.current = 0;
      latest.current.onProgress?.(1);
      invalidate();
      return;
    }
    // Geçişin bütünü: yaklaşma %25, kaplama %20, açılma %55
    const e = now - phaseStart.current;
    const whole = p === 'approach' ? 0.25 * Math.min(1, e / Math.max(0.01, run.current.approach)) : p === 'cover' ? 0.25 + 0.2 * progress.current : p === 'hold' ? 0.45 : 0.45 + 0.55 * progress.current;
    latest.current.onProgress?.(whole);

    if (drawing) {
      const rect = u.uSize!.value.set(size.width, size.height) as Vector2;
      const [cx, cy] = latest.current.center;
      u.uCenter!.value.set(cx, cy);
      const unit = Math.min(rect.x, rect.y) / 2;
      const full = (Math.hypot(Math.max(cx, 1 - cx) * rect.x, Math.max(cy, 1 - cy) * rect.y) / unit) * 1.04;
      const inward = run.current.dir === 'in';
      const c = p === 'cover' ? progress.current : 1;
      const r = p === 'reveal' ? progress.current : 0;
      u.uFade!.value = reducedMotion ? (p === 'reveal' ? r : 0) : -1;
      u.uLiveInside!.value = inward ? 1 : 0;
      u.uSpin!.value = (p === 'reveal' ? r : 0) * (inward ? 0.5 : -0.5);
      if (inward) {
        u.uBlur!.value = 0.85 * smooth(c);
        u.uZoom!.value = 1 + 0.35 * smooth(c) + 0.5 * r;
        u.uDark!.value = 0.42 * smooth(c) * (1 - smooth((r - 0.7) / 0.3) * 0.5);
        u.uRadius!.value = p === 'reveal' ? lensRadius(r, full) : 0;
      } else {
        u.uBlur!.value = 0;
        u.uDark!.value = 0;
        // İçerideki görüntü merceğe sığar, mercek kapanırken çevrede üst seviye belirir.
        const shrink = Math.pow(1 - smooth(r), 1.6);
        u.uZoom!.value = 0.35 + 0.65 * shrink;
        u.uRadius!.value = p === 'reveal' ? full * shrink : full * 1.2;
      }
    }
    invalidate();
  });

  return (
    <>
      {children(shown)}
      <mesh ref={meshRef} geometry={geometry} material={material} frustumCulled={false} renderOrder={1e6} visible={false} raycast={() => null} />
    </>
  );
}
