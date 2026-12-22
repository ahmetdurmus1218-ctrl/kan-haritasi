/**
 * "Bana anlat" sahnesi: tek tuval. Önce bütün vücut (konularla ilgili organlar ışıklı), sonra kamera organa
 * yaklaşır, sonra organın hareketli hücre sahnesi. Sahneler keşif ekranındakilerin aynısıdır; tipik değerlerle
 * çalışır, kişinin kendi dokusu gibi sunulmaz.
 */
import { type ComponentType, type LazyExoticComponent, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { CameraControls, type CameraControlsImpl } from '@react-three/drei';
import { Box3, type PerspectiveCamera } from 'three';
import type { StoryScene, StorySceneId } from '@kh/analysis';
import { MotionDpr, sceneDpr, sceneEvents } from '../explore/perf';
import { BodyScene } from '../anatomy/BodyScene';
import type { StructureHighlight } from '../anatomy/highlight';
import { type BodyModel, webglAvailable } from '../anatomy/models';
import { ORGANS } from '../anatomy/organs';
import { applyShot, frameBox, overviewShot } from '../explore/camera';
import type { InsideSceneProps } from '../explore/inside/kit';
import { SceneThemeContext } from '../explore/inside/kit';
import { Env } from '../explore/sceneEnv';
import { inBody } from '../explore/systems';
import { structureBoxes, useModels } from '../explore/useModels';
import { useResolvedTheme } from '../state/theme';

const SCENES: Record<StorySceneId, LazyExoticComponent<ComponentType<InsideSceneProps>>> = {
  damar: lazy(() => import('../explore/inside/scenes/VesselScene')),
  alveol: lazy(() => import('../explore/inside/scenes/AlveolusScene')),
  nefron: lazy(() => import('../explore/inside/scenes/NephronScene')),
  lobul: lazy(() => import('../explore/inside/scenes/LobuleScene')),
  adacik: lazy(() => import('../explore/inside/scenes/IsletScene')),
  folikul: lazy(() => import('../explore/inside/scenes/FollicleScene')),
  ilik: lazy(() => import('../explore/inside/scenes/MarrowScene')),
  kan: lazy(() => import('../explore/inside/scenes/BloodScene')),
};

const WIDE = new Set(['bones', 'skin', 'skeletal-muscle', 'joints', 'blood', 'vessels', 'nerves']);
const EMPTY = new Set<string>();
const NO_LIGHT = new Map<string, StructureHighlight>();
const NO_PARAMS = {};
const noop = () => undefined;

function OnResize({ run }: { run: () => void }) {
  const size = useThree((s) => s.size);
  const cb = useRef(run);
  cb.current = run;
  useEffect(() => cb.current(), [size.width, size.height]);
  return null;
}

export type StoryView = { kind: 'all' } | { kind: 'organ'; structure: string; parts?: string[]; levels?: string[]; names?: string[]; side?: 'left' | 'right' } | { kind: 'scene'; structure: string; scene: StoryScene };

export default function StoryStage({ view, body, highlights, label }: { view: StoryView; body: BodyModel; highlights: Map<string, StructureHighlight>; label: string }) {
  const theme = useResolvedTheme();
  const [webgl] = useState(webglAvailable);
  const [lost, setLost] = useState(false);
  const [controls, setControls] = useState<CameraControlsImpl | null>(null);
  const camera = useRef<PerspectiveCamera | null>(null);
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const structure = view.kind === 'all' ? null : view.structure;
  const wanted = useMemo(() => (structure ? [structure] : []), [structure]);
  const models = useModels(body, structure === 'skeletal-muscle', wanted);
  const parts = useMemo(() => [...models.parts, ...models.schematic], [models.parts, models.schematic]);
  const boxes = useMemo(() => structureBoxes(parts), [parts]);
  // Rapordaki yer: bölüm (ör. sağ akciğer alt lobu), taraf (kişinin solu +x) ya da omur seviyesi ("L4–L5": iki omur ve aradaki disk)
  const spot = view.kind === 'organ' && (view.parts || view.levels || view.names || view.side) ? view : null;
  const focusParts = useMemo(() => {
    if (!spot) return null;
    const own = models.parts.filter((p) => p.structure === spot.structure);
    let pick = spot.parts ? own.filter((p) => p.label && spot.parts!.includes(p.label)) : own;
    if (!pick.length) pick = own;
    if (spot.names) {
      const named = pick.filter((p) => spot.names!.some((x) => p.element?.tr?.toLocaleLowerCase('tr').includes(x)));
      if (named.length) pick = named;
    }
    if (spot.levels) {
      const tags = spot.levels.flatMap((l) => (l.length === 1 ? [`(${l}`] : l.includes('–') ? [`(${l})`, ...l.split('–').map((x) => `(${x})`)] : [`(${l})`]));
      pick = pick.filter((p) => tags.some((x) => p.element?.tr?.includes(x)));
    }
    if (spot.side) {
      const half = pick.filter((p) => (spot.side === 'left' ? p.box.min.x + p.box.max.x > 0.02 : p.box.min.x + p.box.max.x < -0.02));
      if (half.length) pick = half;
    }
    return pick.length && pick.length < own.length ? new Set(pick.map((p) => p.id)) : null;
  }, [spot, models.parts]);
  const box = useMemo(() => {
    const whole = structure ? boxes.get(structure) : undefined;
    if (!whole || !focusParts) return whole;
    const b = new Box3();
    for (const p of models.parts) if (focusParts.has(p.id)) b.union(p.box);
    return b;
  }, [structure, boxes, focusParts, models.parts]);
  // Özette yalnız konuların organları öne çıkar, vücudun geri kalanı saydam kalır (iskelet gibi her yere yayılan yapı tek başına odak olmaz)
  const focus = useMemo(() => {
    if (structure) return new Set([structure]);
    const local = [...highlights.keys()].filter((s) => !WIDE.has(s));
    return local.length ? new Set(local) : null;
  }, [structure, highlights]);
  const Scene = view.kind === 'scene' ? SCENES[view.scene.id] : null;
  const state = useMemo(
    () => (view.kind === 'scene' ? { scene: view.scene.id, stage: view.scene.stage, playing: !reduced, speed: 1, auto: false, selected: null, view: 'typical' as const, process: true } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view.kind === 'scene' ? `${view.scene.id}:${view.scene.stage}` : '', reduced],
  );

  const inScene = useRef(false);
  const frame = useCallback(
    (animate: boolean) => {
      const cam = camera.current;
      if (Scene) inScene.current = true;
      if (!controls || !cam || Scene) return;
      controls.minDistance = 0.04;
      controls.maxDistance = 7;
      if (structure && !box) return;
      const shot = structure && box ? frameBox(box, ORGANS[structure]?.view ?? [0, 5], cam, focusParts ? (view.kind === 'organ' && view.levels ? 1.9 : 1.6) : 1.15, 0.03) : overviewShot(cam);
      // Hücre sahnesinin ölçeği vücudunkinden ayrıdır: oradan uçulmaz, organın biraz gerisine konup yaklaşılır
      if (inScene.current) {
        inScene.current = false;
        void controls.setFocalOffset(0, 0, 0, false);
        void applyShot(controls, { ...shot, position: shot.position.map((v, i) => shot.target[i]! + (v - shot.target[i]!) * 1.4) as typeof shot.position }, false);
      }
      void applyShot(controls, shot, animate && !reduced);
    },
    [controls, structure, box, focusParts, view, Scene, reduced],
  );
  useEffect(() => frame(true), [frame]);

  if (!webgl || lost)
    return <p className="flex h-full items-center justify-center p-6 text-center text-sm text-fg-muted" data-testid="story-stage" data-ready="true">Bu cihazda 3B görüntü açılamadı; anlatım aşağıda aynen sürüyor.</p>;
  const ready = Scene ? true : models.done || !!box;
  return (
    <div className="kh-stage relative h-full w-full" data-testid="story-stage" data-view={view.kind} data-structure={structure ?? ''} data-lit={focusParts ? focusParts.size : 0} data-scene={view.kind === 'scene' ? view.scene.id : ''} data-ready={ready ? 'true' : 'false'}>
      <Canvas
        className="!absolute inset-0 touch-none"
        frameloop="demand"
        dpr={sceneDpr()}
        events={sceneEvents}
        gl={{ antialias: true, alpha: true, localClippingEnabled: true }}
        camera={{ fov: 35, near: 0.01, far: 60, position: [0, 0.1, 3.6] }}
        onCreated={({ gl, camera: c }) => {
          camera.current = c as PerspectiveCamera;
          gl.domElement.setAttribute('role', 'img');
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setLost(true);
          });
        }}
        aria-label={label}
      >
        <SceneThemeContext.Provider value={theme}>
          <MotionDpr />
          <BodyScene
            parts={models.parts}
            schematic={models.schematic}
            visible={!Scene}
            isVisible={(s) => inBody(s, body) && (s === structure || (s !== 'skeletal-muscle' && s !== 'joints'))}
            highlights={focusParts ? NO_LIGHT : highlights}
            focus={focus}
            focusParts={focusParts}
            {...(focusParts ? { partTint: '#f0a020' } : {})}
            dim={view.kind === 'all' ? 0.04 : 0}
            skinMode={structure === 'skin' ? 'solid' : 'xray'}
            accent={focusParts ? '#e08a00' : theme === 'light' ? '#0a7d95' : '#37d6c4'}
            reducedMotion={reduced}
            onPick={noop}
            onHover={noop}
            hidden={EMPTY}
            isolate={false}
            innerView={false}
            clip={null}
            theme={theme}
            partLevel={null}
            muted={null}
          />
          {Scene && state && (
            <Suspense fallback={null}>
              <Scene key={state.scene} state={state} onSelect={noop} reducedMotion={reduced} params={NO_PARAMS} {...(structure ? { origin: structure } : {})} theme={theme} />
            </Suspense>
          )}
          {!Scene && (
            <>
              <ambientLight intensity={theme === 'light' ? 0.5 : 0.24} />
              <directionalLight position={[1.2, 2, 2.5]} intensity={theme === 'light' ? 1.2 : 1.05} />
              <directionalLight position={[-1.5, 0.5, -2]} intensity={0.35} />
            </>
          )}
          <Env intensity={theme === 'light' ? 0.95 : 0.75} />
          <CameraControls ref={setControls} makeDefault minDistance={0.04} maxDistance={7} smoothTime={0.55} draggingSmoothTime={0.1} dollySpeed={0.6} />
          <OnResize run={() => frame(false)} />
        </SceneThemeContext.Provider>
      </Canvas>
      {!ready && <span className="pointer-events-none absolute inset-x-0 top-3 mx-auto w-fit rounded-full bg-ink-950/80 px-3 py-1 text-xs text-fg-muted">3B vücut yükleniyor… %{Math.round(models.progress * 100)}</span>}
    </div>
  );
}
