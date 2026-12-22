/**
 * Tek bir yapının gerçek 3B modeli: vücuttaki yerinde, çevresi soluk. Sürükleyerek döner, yakınlaşır;
 * kesiti olan organlarda "İçini göster" aynı modeli açar. Atlas sayfasında kullanılır.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { CameraControls, type CameraControlsImpl } from '@react-three/drei';
import { Box3, type PerspectiveCamera } from 'three';
import { MotionDpr, sceneDpr, sceneEvents } from '../explore/perf';
import { BodyScene } from '../anatomy/BodyScene';
import { type BodyModel, webglAvailable } from '../anatomy/models';
import { ORGANS } from '../anatomy/organs';
import { sectionPlane, sectionSpec, sectionable } from '../anatomy/section';
import { useModels, structureBoxes } from '../explore/useModels';
import { inBody } from '../explore/systems';
import { applyShot, frameBox } from '../explore/camera';
import { Env } from '../explore/sceneEnv';
import { useResolvedTheme } from '../state/theme';

const NONE = new Map<never, never>();
const EMPTY = new Set<string>();
/** Kadrajın yükseklik sınırı (m, vücut koordinatı). */
const FRAME_Y: Record<string, [number, number]> = { 'abdominal-vessels': [0.02, 0.46], 'lymph-node': [0.0, 0.78] };
const noop = () => undefined;

function OnResize({ run }: { run: () => void }) {
  const size = useThree((s) => s.size);
  const cb = useRef(run);
  cb.current = run;
  useEffect(() => cb.current(), [size.width, size.height]);
  return null;
}

export default function OrganStage({ structure, part, body }: { structure: string; part?: string; body: BodyModel }) {
  const theme = useResolvedTheme();
  const [webgl] = useState(webglAvailable);
  const [cut, setCut] = useState(false);
  const [controls, setControls] = useState<CameraControlsImpl | null>(null);
  const camera = useRef<PerspectiveCamera | null>(null);
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const wanted = useMemo(() => [structure], [structure]);
  const models = useModels(body, structure === 'skeletal-muscle', wanted);
  const parts = useMemo(() => [...models.parts, ...models.schematic], [models.parts, models.schematic]);
  const boxes = useMemo(() => structureBoxes(parts), [parts]);
  // Birkaç uzak dal kadrajı tüm vücuda açmasın: karın damarlarında karın, lenf düğümlerinde gövde ve boyun.
  const box = useMemo(() => {
    const b = boxes.get(structure)?.clone();
    const limit = FRAME_Y[structure];
    if (b && limit) {
      b.min.y = Math.max(b.min.y, limit[0]);
      b.max.y = Math.min(b.max.y, limit[1]);
    }
    return b;
  }, [boxes, structure]);
  const own = useMemo(() => parts.filter((p) => p.structure === structure), [parts, structure]);
  const focusParts = useMemo(() => {
    const ids = part ? own.filter((p) => p.label === part).map((p) => p.id) : [];
    return ids.length ? new Set(ids) : null;
  }, [own, part]);
  const target = useMemo(() => {
    if (!focusParts) return box;
    const b = new Box3();
    for (const p of own) if (focusParts.has(p.id)) b.union(p.box);
    return b;
  }, [focusParts, own, box]);
  const focus = useMemo(() => new Set([structure]), [structure]);
  const isSkin = structure === 'skin';
  const canCut = sectionable(structure) && !!box;
  const plane = useMemo(() => (cut && box ? sectionPlane(structure, box) : null), [cut, box, structure]);
  const schematicOnly = own.length > 0 && !own.some((p) => 'geometry' in p);

  const frame = useCallback(
    (animate: boolean) => {
      if (!controls || !camera.current || !target) return;
      const view = cut ? sectionSpec(structure).view : (ORGANS[structure]?.view ?? [0, 5]);
      void applyShot(controls, frameBox(target, view, camera.current, focusParts && !cut ? 1.9 : 1.2, 0.015), animate && !reduced);
    },
    [controls, target, cut, structure, focusParts, reduced],
  );
  useEffect(() => frame(true), [frame]);

  if (!webgl) return <p className="p-5 text-sm">Bu cihazda 3B görüntüleme (WebGL) kullanılamıyor.</p>;
  return (
    <div className="kh-stage relative h-full w-full" data-testid="organ-stage" data-structure={structure} data-body={body} data-ready={box && models.done ? 'true' : 'false'} data-parts={own.length} data-cut={cut}>
      <Canvas
        className="!absolute inset-0 touch-none"
        frameloop="demand"
        dpr={sceneDpr()}
        events={sceneEvents}
        gl={{ antialias: true, alpha: true, localClippingEnabled: true }}
        camera={{ fov: 32, near: 0.002, far: 40, position: [0, 0.1, 3.6] }}
        onCreated={({ gl, camera: c }) => {
          camera.current = c as PerspectiveCamera;
          gl.localClippingEnabled = true;
          gl.domElement.setAttribute('role', 'img');
          gl.domElement.setAttribute('aria-label', '3B organ modeli. Döndürmek için sürükle.');
        }}
      >
        <MotionDpr />
        <BodyScene
          parts={models.parts}
          schematic={models.schematic}
          visible
          isVisible={(s) => inBody(s, body) && (s === structure || (!isSkin && (s !== 'skeletal-muscle' && s !== 'joints')))}
          highlights={NONE}
          focus={isSkin ? null : focus}
          focusParts={focusParts}
          skinMode={isSkin ? 'solid' : cut ? 'hidden' : 'xray'}
          accent={theme === 'light' ? '#0a7d95' : '#37d6c4'}
          reducedMotion={reduced}
          onPick={noop}
          onHover={noop}
          hidden={EMPTY}
          isolate={cut}
          innerView={false}
          clip={plane}
          section={cut}
          theme={theme}
          partLevel={focusParts ? structure : null}
          muted={null}
        />
        <ambientLight intensity={0.24} />
        <directionalLight position={[1.2, 2, 2.5]} intensity={1.05} />
        <directionalLight position={[-1.5, 0.5, -2]} intensity={0.35} />
        <Env intensity={0.75} />
        <CameraControls ref={setControls} makeDefault minDistance={0.04} maxDistance={7} smoothTime={0.4} draggingSmoothTime={0.1} dollySpeed={0.6} />
        <OnResize run={() => frame(false)} />
      </Canvas>
      {!(box && models.done) && (
        <span className="pointer-events-none absolute inset-x-0 top-3 mx-auto w-fit rounded-full bg-black/60 px-3 py-1 text-xs text-white">
          {models.done && !box ? 'Bu yapının modeli yüklenemedi ya da paketi kapalı.' : `3B model yükleniyor… %${Math.round(models.progress * 100)}`}
        </span>
      )}
      {schematicOnly && <span className="pointer-events-none absolute left-3 top-3 rounded-xl bg-black/60 px-3 py-1 text-xs text-white">Şematik çizim</span>}
      {canCut && (
        <button type="button" className="absolute bottom-2 left-2 min-h-11 rounded-2xl bg-black/60 px-4 text-sm text-white" aria-pressed={cut} onClick={() => setCut(!cut)}>
          {cut ? 'Dış görünüm' : 'İçini göster'}
        </button>
      )}
      <button type="button" className="absolute bottom-2 right-2 min-h-11 rounded-2xl bg-black/60 px-4 text-sm text-white" onClick={() => frame(true)}>
        Ortala
      </button>
    </div>
  );
}
