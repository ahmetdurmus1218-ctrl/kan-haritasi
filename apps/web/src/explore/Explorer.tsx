import { bodyFor } from '../lib/bodyChoice';
import { type ComponentType, type LazyExoticComponent, type RefObject, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CameraControls, type CameraControlsImpl } from '@react-three/drei';
import { Box3, type BufferGeometry, MathUtils, type Matrix4, type PerspectiveCamera, Plane, Sphere, Vector3 } from 'three';
import { Env } from './sceneEnv';
import { type Sex, type SystemId, partDef, structureById, systemById, testByKey } from '@kh/catalog';
import { type LabObservation, interiorArchetype, interiorById, interiorFor, interiorPersonal, interiorProvenance, stagePersonal } from '@kh/analysis';
import { useHealthModel } from '../lib/analysisBridge';
import { useUnlockedVault } from '../state/VaultContext';
import { type Route, type SimulationMode, go } from '../state/router';
import { useSetting } from '../state/settings';
import { useResolvedTheme } from '../state/theme';
import { buildSeries, useReports } from '../lib/useReports';
import { loadSex } from '../lib/reports';
import { severityWeights, useInterpretation } from '../lib/interpretation';
import { studiesForStructure, useImagingStudies } from '../lib/imagingStudies';
import { CATEGORY_SHORT } from '../lib/imaging';
import { formatDate } from '../lib/format';
import { highlightName, highlightsFrom, withFindingHighlights, withImagingHighlights } from '../anatomy/highlight';
import { MotionDpr, sceneDpr, sceneEvents } from './perf';
import { BodyScene, type PickInfo, type PointerInfo } from '../anatomy/BodyScene';
import { ORGANS, insidesOf } from '../anatomy/organs';
import { regionAt, regionDef } from '../anatomy/regions';
import { interiorOffset, interiorParts, sectionPlane, sectionSpec, sectionable, stageParts } from '../anatomy/section';
import { partLabel, partLatin } from '../anatomy/names';
import { interiorForStructure, routeForNode } from '../lib/anatomyNav';
import { type BodyModel, elementKey, webglAvailable } from '../anatomy/models';
import { highlightColor } from '../anatomy/palette';
import { useLook } from '../anatomy/surface';
import { Banner } from '../components/ui';
import { ChevronLeftIcon, LayersIcon, MaximizeIcon, MinimizeIcon, SearchIcon, XIcon } from '../components/icons';
import { setImmersive, useImmersive } from '../state/immersive';
import { useModels, structureBoxes } from './useModels';
import { INTRO_START, OVERVIEW, PRESETS, type Shot, applyShot, direction, frameBox, overviewShot, panelOffset, shotDistance } from './camera';
import { type Phase, SceneDirector } from './SceneDirector';
import { type Entry, InteriorWorld, type Leaving, WORLD_FOV, type WorldView } from './inside/InteriorScene';
import { type ActionTarget, LEVEL_DEPTH, type LevelAction, type LevelView, clampStage, levelActions, levelCrumbs, levelView, shortTitle, structureOfInterior } from './interiorNav';
import { LevelDock } from './LevelDock';
import { BodyIntroPanel, OrganPanel, type OrganTab, SystemPanel, TestPanel, elementLabel, vesselParts } from './BodyPanels';
import { MENU_SYSTEMS, inBody, isSystemId, structuresOfSystem, systemColor } from './systems';
import { type CloudData, CloudAnchor, OrganCloud, useCloudRefs } from './OrganCloud';
import { SearchOverlay, elementItems } from './SearchOverlay';
import { CLIP_OFF, type ClipState, ClipPanel, HelpOverlay, ToolBar } from './Tools';
import { ViewSheet } from './ViewSheet';
import { Breadcrumb, Caps, ContextSheet, type Crumb, DEFAULT_LAYERS, type Layers, LayersMenu, LoadingLine, Tooltip, type ViewName, ViewControls } from './ui';
import { INSIDE, type InsideId, resolveInside } from './inside/registry';
import { INSIDE_CONTENT } from './inside/content';
import { TISSUE_IDS, type TissueId } from './inside/tissues';
import { useInside } from './inside/state';
import { InsidePanel, SimulationBadge } from './inside/InsidePanel';
import { personalFor } from './inside/personal';
import { type InsideSceneProps, type SimScrub, SimScrubContext, StageDepthContext, SceneThemeContext } from './inside/kit';
import type { InsideState } from './inside/state';
import { useLabelBus } from './labels/bus';
import { LabelAnchors } from './labels/LabelAnchors';
import { LabelOverlay } from './labels/LabelOverlay';
import { FlowRoutes, routesFor } from './labels/FlowRoutes';
import { ScaleRail } from './labels/ScaleRail';
import { DiveOverlay } from './labels/DiveOverlay';
import { ResultCard } from './labels/ResultCard';
import { TimelineBar } from './labels/TimelineBar';
import { timelineOf } from './labels/timeline';
import { type LabelText, UNIT_LAYERS, objectText, partText, wholeText, worldText } from './labels/text';
import { BODY_SIZE, type RailNode, fieldOf, formatZoom, passText, railIndex, railNodes, railPosition, sizeOf } from './labels/scale';

type ExploreRoute = Extract<Route, { name: 'body' }> | Extract<Route, { name: 'simulation' }> | Extract<Route, { name: 'interior' }>;

/** Seviye geçişlerinde perde kapanmadan önce kameranın hareket süresi (saniye). */
const DIVE_DELAY = 0.8;
const DEEPER_DELAY = 0.6;
const UP_DELAY = 0.45;

/** Gezinme hedefinden rota. */
function routeOf(def: { organId: string }, t: ActionTarget): Route {
  if ('stage' in t) return { name: 'interior', id: def.organId, stage: t.stage + 1 };
  if ('interior' in t) return { name: 'interior', id: t.interior };
  if ('body' in t) return { name: 'body', structure: t.body };
  if ('graph' in t) return routeForNode(t.graph);
  return { name: 'body' };
}

/** Kesitte yalnız biri kadrajlanan çift organlar. */
const PAIRED = new Set(['kidneys', 'eyes', 'ear', 'adrenals', 'ovaries', 'testes', 'breasts', 'fallopian-tubes', 'knee']);
const paired = (structure: string, interior?: string) => PAIRED.has(structure) || interior === 'urinary-tract.renal-pelvis' || interior === 'ic.parathyroid';
const halves = new WeakMap<object, Box3>();
/** Parçanın, kişinin solunda (x > 0) kalan yarısının kutusu; sol-sağ aynı ağda gelebilir. */
function leftHalf(p: { geometry?: BufferGeometry; matrix?: Matrix4; box: Box3 }): Box3 {
  if (p.box.min.x >= 0 || p.box.max.x <= 0) return p.box.min.x >= 0 ? p.box : new Box3();
  const pos = p.geometry?.getAttribute('position');
  if (!pos || !p.matrix) return p.box;
  let b = halves.get(p.geometry!);
  if (!b) {
    b = new Box3();
    const v = new Vector3();
    for (let i = 0; i < pos.count; i++) if (v.fromBufferAttribute(pos, i).applyMatrix4(p.matrix).x > 0) b.expandByPoint(v);
    halves.set(p.geometry!, b);
  }
  return b;
}

/** Görünür alan (panelin kapatmadığı kısım) için kadraj mesafesi çarpanı. */
function coverFactor(cam: PerspectiveCamera, vp: { width: number; height: number }, cover: { right: number; bottom: number; top?: number }): number {
  if (vp.width <= 0 || vp.height <= 0) return 1;
  const vt = Math.tan(MathUtils.degToRad(cam.fov) / 2);
  const aspect = vp.width / vp.height;
  const full = Math.min(vt, vt * aspect);
  const fh = Math.max(0.4, (vp.height - cover.bottom - (cover.top ?? 0)) / vp.height);
  const fw = Math.max(0.4, (vp.width - cover.right) / vp.width);
  const vis = Math.min(vt * fh, vt * aspect * fw);
  return Math.sin(Math.atan(full)) / Math.sin(Math.atan(vis));
}

// Doku atlası sahnelerinin hepsi tek bir veri güdümlü bileşenle çizilir.
const TissueScene = lazy(() => import('./inside/scenes/TissueScene'));

const SCENES: Partial<Record<InsideId, LazyExoticComponent<ComponentType<InsideSceneProps>>>> = {
  damar: lazy(() => import('./inside/scenes/VesselScene')),
  alveol: lazy(() => import('./inside/scenes/AlveolusScene')),
  nefron: lazy(() => import('./inside/scenes/NephronScene')),
  lobul: lazy(() => import('./inside/scenes/LobuleScene')),
  adacik: lazy(() => import('./inside/scenes/IsletScene')),
  folikul: lazy(() => import('./inside/scenes/FollicleScene')),
  ilik: lazy(() => import('./inside/scenes/MarrowScene')),
  kan: lazy(() => import('./inside/scenes/BloodScene')),
  noron: lazy(() => import('./inside/scenes/NeuronScene')),
  retina: lazy(() => import('./inside/scenes/RetinaScene')),
  koklea: lazy(() => import('./inside/scenes/CochleaScene')),
  kalpkasi: lazy(() => import('./inside/scenes/HeartMuscleScene')),
  sarkomer: lazy(() => import('./inside/scenes/SarcomereScene')),
  osteon: lazy(() => import('./inside/scenes/BoneScene')),
  mide: lazy(() => import('./inside/scenes/StomachScene')),
  villus: lazy(() => import('./inside/scenes/VillusScene')),
  deri: lazy(() => import('./inside/scenes/SkinScene')),
  hucre: lazy(() => import('./inside/scenes/CellScene')),
  hormon: lazy(() => import('./inside/scenes/HormoneScene')),
  lenf: lazy(() => import('./inside/scenes/LymphScene')),
  ovaryum: lazy(() => import('./inside/scenes/OvaryScene')),
  testis: lazy(() => import('./inside/scenes/TestisScene')),
  ...(Object.fromEntries(TISSUE_IDS.map((id) => [id, TissueScene])) as Record<TissueId, typeof TissueScene>),
};

const SCORE_WORD = ['', 'hafif', 'orta', 'belirgin'];

/** Tembel yüklenen sahne hazırlanırken arayüze haber verir (tuval dışında yükleniyor yazısı için). */
function ScenePending({ onChange }: { onChange: (v: boolean) => void }) {
  useEffect(() => {
    onChange(true);
    return () => onChange(false);
  }, [onChange]);
  return null;
}

/** Açılış yalnızca oturumda bir kez oynar. */
let introPlayed = false;

const CARDIO_LAYER = new Set(['heart', 'coronary-arteries', 'aorta', 'carotid-arteries', 'pulmonary-vessels', 'veins', 'renal-vessels', 'abdominal-vessels', 'eye-vessels', 'limb-vessels']);

function layerAllows(layers: Layers, structure: string): boolean {
  if (structure === 'bones' || structure === 'joints') return layers.skeleton;
  if (structure === 'skeletal-muscle') return layers.muscles;
  if (CARDIO_LAYER.has(structure)) return layers.cardio;
  if (structure === 'lungs' || structure === 'airways') return layers.respiratory;
  if (structure === 'brain' || structure === 'spinal-cord' || structure === 'eyes' || structure === 'nerves' || structure === 'ear' || structure === 'hypothalamus' || structure === 'pineal') return layers.nervous;
  return layers.organs;
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

export function Explorer({ route }: { route: ExploreRoute }) {
  const vault = useUnlockedVault();
  const { reports } = useReports();
  const reducedMotion = useReducedMotion();
  const theme = useResolvedTheme();
  const [sex, setSex] = useState<Sex>('unspecified');
  const [bodyPref, setBodyPref] = useSetting('bodyModel');
  const [layers, setLayers] = useState<Layers>(DEFAULT_LAYERS);
  const look = useLook();
  const [layersOpen, setLayersOpen] = useState(false);
  /** Telefonda bütün görünüm seçenekleri bu sayfada. */
  const [viewOpen, setViewOpen] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);
  const [contextLost, setContextLost] = useState(false);
  const [webgl] = useState(webglAvailable);
  const [origin, setOrigin] = useState<[number, number]>([0, 0]);
  // Araçlar
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [isolate, setIsolate] = useState(false);
  /** Organı vücuttan ayır: odaktaki yapı vücudun önüne taşınır (tek başına döndürülüp incelenir). */
  const [detached, setDetached] = useState(false);
  const [innerView, setInnerView] = useState(false);
  const [clip, setClip] = useState<ClipState>(CLIP_OFF);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  /** Sonuçla ilişkili organlar belirgin, diğerleri soluk (yalnızca sonuç varken). */
  const [resultFocus, setResultFocus] = useState(true);
  // Bilgi bulutu ve panel
  const [scenePending, setScenePending] = useState(false);
  const [cloud, setCloud] = useState<{ structure: string; partId: string | null; point: [number, number, number] } | null>(null);
  const cloudRefs = useCloudRefs();
  const [sheetExpand, setSheetExpand] = useState(0);
  const [panelTab, setPanelTab] = useState<{ tab: OrganTab; n: number } | null>(null);
  // "Yalnızca model": paneller ve uygulama çerçevesi gizlenir; döndürme, yakınlaştırma ve dokunma çalışır.
  const immersive = useImmersive();
  useEffect(() => () => setImmersive(false), []);

  useEffect(() => {
    loadSex(vault).then(setSex, () => undefined);
  }, [vault]);

  const switchBody = useCallback((b: BodyModel) => setBodyPref(b), [setBodyPref]);

  /* ---------------------------------------------------------- rota → seviye */
  const inside = route.name === 'simulation' ? resolveInside(route.id) : null;
  const mode: SimulationMode | undefined = route.name === 'simulation' ? route.mode : undefined;
  const fromStructure = route.name === 'simulation' && route.from && structureById.has(route.from) ? route.from : undefined;
  // "İçine gir": organın iç dünyası, her basamak bir gezinme seviyesi (rota → seviye → sahne → kamera).
  const interiorDef = route.name === 'interior' ? (interiorById(route.id) ?? interiorFor(route.id)) : undefined;
  const routeStage = route.name === 'interior' ? route.stage : undefined;
  const lv = useMemo(() => (interiorDef ? levelView(interiorDef, clampStage(interiorDef, routeStage)) : null), [interiorDef, routeStage]);
  const interiorStructure = interiorDef ? structureOfInterior(interiorDef) : undefined;
  // İçeri girilirken (geçiş sürerken) vücut sahnesi girilen organa odaklı kalır.
  const structure = route.name === 'body' ? (route.structure && structureById.has(route.structure) ? route.structure : undefined) : route.name === 'interior' ? interiorStructure : fromStructure;
  // Yalnız bir cinsiyette bulunan yapı (ör. rahim, prostat) o vücutta açılır. Kullanıcı vücudu kendisi seçtiyse
  // vücut haritası seçimine uyar ve "bu vücutta yok" der; iç görünümde yapı yine kendi vücudunda gösterilir.
  const body: BodyModel = bodyPref === 'auto' || route.name === 'interior' ? bodyFor(structure, bodyPref, sex) : bodyPref;
  const routePart = route.name === 'body' ? route.part : undefined;
  const system: SystemId | undefined = route.name === 'body' && isSystemId(route.system) ? route.system : undefined;
  const focusTest = route.name === 'body' && route.focus && testByKey.has(route.focus) ? route.focus : undefined;
  // Kaslar isteğe bağlı (+4 MB): katman açılınca ya da odaktaki yapı/sistem/test kaslarla ilgiliyse yüklenir (ör. CK).
  const focusTestMuscles = focusTest ? (testByKey.get(focusTest)?.structures.includes('skeletal-muscle') ?? false) : false;
  const wantMuscles = layers.muscles || structure === 'skeletal-muscle' || system === 'musculoskeletal' || focusTestMuscles;
  const [musclesRequested, setMusclesRequested] = useState(false);
  useEffect(() => {
    if (wantMuscles) setMusclesRequested(true);
  }, [wantMuscles]);
  const packFocus = useMemo(() => (structure ? [structure] : system ? structuresOfSystem(system, body) : focusTest ? (testByKey.get(focusTest)?.structures ?? []) : []), [structure, system, focusTest, body]);
  const models = useModels(body, musclesRequested, packFocus);
  const allParts = useMemo(() => [...models.parts, ...models.schematic], [models.parts, models.schematic]);
  const rawBoxes = useMemo(() => structureBoxes(allParts), [allParts]);
  // Doğrudan bir iç dünya adresiyle açılınca önce organ 3B vücutta gösterilir, sonra kamera içine dalar.
  const [diveOk, setDiveOk] = useState(() => !(route.name === 'interior' && interiorStructure));
  const holding = !!lv && !diveOk;
  // İçine gir'in ilk adımları (iç dünya, bölümler): organın gerçek modeli kesitle açılır — vücut sahnesinde
  // kalınır, prosedürel sahneye geçilmez. Duvar, doku ve hücre ancak "Daha derine in" ile gelir.
  // Kesit yalnız gerçek modeli olan yapılarda (şematik çizimin — ör. paketsiz kulak, tiroid — kesiti anlamsız)
  const realStructures = useMemo(() => new Set(models.parts.map((p) => p.structure)), [models.parts]);
  // Aynı basamağın şematik (hareketli) iç sahnesi isteğe bağlıdır: "Şematik iç görünüm" düğmesi. Başka organa geçince kesite dönülür.
  const [schematicOf, setSchematicOf] = useState<string | null>(null);
  const canSection = !!lv && (lv.level === 'interior' || lv.level === 'region') && sectionable(interiorStructure) && rawBoxes.has(interiorStructure);
  const schematicInside = canSection && schematicOf === lv?.def.organId;
  const section = canSection && !holding && !schematicInside;
  // Kesit yalnız gerçek modelde; şematik çizimde (paketsiz kulak, tiroid) organ dıştan gösterilir ve paket önerilir.
  const sectionCut = section && realStructures.has(interiorStructure!);
  const sceneKey = inside ? `inside:${inside.scene}` : lv && !holding && !section ? lv.sceneKey : 'body';
  const [shownKey, setShownKey] = useState(sceneKey);
  // Seviye geçiş yönü: derine (kamera yaklaşır → perde → yeni sahneye dışarıdan girer) ya da yukarı (geri çekilir).
  const levelByKey = useRef(new Map<string, LevelView>());
  if (lv) levelByKey.current.set(lv.sceneKey, lv);
  const depthOf = (k: string) => (k === 'body' ? LEVEL_DEPTH.organ * 100 : k.startsWith('inside:') ? LEVEL_DEPTH.tissue * 100 : (() => {
    const l = levelByKey.current.get(k);
    return l ? LEVEL_DEPTH[l.level] * 100 + l.idx : 0;
  })());
  const trans = useRef({ target: sceneKey, dir: 'in' as 'in' | 'out' });
  if (trans.current.target !== sceneKey) trans.current = { target: sceneKey, dir: depthOf(sceneKey) >= depthOf(shownKey) ? 'in' : 'out' };
  const dir = trans.current.dir;
  const leaving: Leaving = sceneKey !== shownKey ? dir : null;
  const entry: Entry = dir === 'in' ? 'outside' : 'deeper';
  const transitionDelay = sceneKey === shownKey ? 0 : shownKey === 'body' ? (structure ? DIVE_DELAY : 0) : dir === 'in' ? DEEPER_DELAY : UP_DELAY;
  const shownLv = shownKey.startsWith('ic:') || shownKey.startsWith('in:') ? (levelByKey.current.get(shownKey) ?? null) : null;
  const [phase, setPhase] = useState<Phase>('idle');
  const shownInside = shownKey.startsWith('inside:') ? (shownKey.slice(7) as InsideId) : null;
  const [partKey, setPartKey] = useState<string | null>(null);
  useEffect(() => {
    setPartKey(null);
    setIsolate(false);
    setInnerView(false);
    setDetached(false);
  }, [structure]);
  useEffect(() => {
    // Seviye değişince bulut yalnızca aynı yapıya aitse kalır.
    setCloud((c) => (c && c.structure === structure && !inside ? c : null));
  }, [structure, system, focusTest, inside]);

  const [insideState, insideActions] = useInside(shownInside, !!inside?.startSimulation && shownInside === inside.scene, shownInside === inside?.scene ? mode : undefined);

  /* ---------------------------------------------------------- veri */
  const series = useMemo(() => (reports ? buildSeries(reports) : []), [reports]);
  const seriesMap = useMemo(() => new Map(series.map((s) => [s.test.key, s])), [series]);
  const interp = useInterpretation(series, sex);
  const studies = useImagingStudies();
  const { model: health } = useHealthModel();
  const weights = useMemo(() => severityWeights(interp), [interp]);
  // Tahlil vurgularına referans dışı görüntüleme ölçümleri de eklenir (bir tahlile odaklanılmadıkça).
  const highlights = useMemo(() => {
    const base = highlightsFrom(series, focusTest, weights);
    if (focusTest || !studies) return base;
    const withMeasures = withImagingHighlights(base, studies.flatMap((st) => st.abnormal));
    // Sağ-sol ön kontrolü (fotoğraf asimetrisi) 3B'de vurgulanmaz: bir organ bulgusu değildir.
    return withFindingHighlights(withMeasures, studies.flatMap((st) => st.findings.map((f) => ({ ...f, fileId: st.head.id }))));
  }, [series, focusTest, weights, studies]);
  const detach = useMemo(() => {
    const b = detached && structure ? rawBoxes.get(structure) : undefined;
    if (!b || !structure) return null;
    // Vücudun önüne: organın derinliğine göre yeterince ileri (+Z ön), gövdeden ayrı görünsün.
    const size = b.getSize(new Vector3());
    const offset: [number, number, number] = [0, 0, +(0.22 + Math.max(size.x, size.z) * 1.4).toFixed(3)];
    return { structure, offset };
  }, [detached, structure, rawBoxes]);
  const boxes = useMemo(() => {
    if (!detach) return rawBoxes;
    const m = new Map(rawBoxes);
    m.set(detach.structure, rawBoxes.get(detach.structure)!.clone().translate(new Vector3(...detach.offset)));
    return m;
  }, [rawBoxes, detach]);
  const vessels = useMemo(() => (structure ? vesselParts(allParts, structure) : []), [allParts, structure]);
  // Arama: yüklü modeldeki tek yapılar (kemikler, paket yapıları)
  const elementSearch = useMemo(() => {
    const seen = new Set<string>();
    const items: Parameters<typeof elementItems>[0] = [];
    for (const p of models.parts) {
      if (!p.element) continue;
      const key = elementKey(p.structure, p.element.id);
      if (seen.has(key)) continue;
      seen.add(key);
      const s = structureById.get(p.structure);
      items.push({
        title: elementLabel(p.element),
        sub: [s?.nameTr, partLabel(p.structure, p.label)].filter(Boolean).join(' · '),
        latin: p.element.la ?? (p.element.tr ? p.element.en : undefined),
        en: p.element.en,
        color: systemColor(s?.systems[0]),
        structure: p.structure,
        key,
      });
    }
    return elementItems(items);
  }, [models.parts]);
  const part = vessels.find((v) => v.id === partKey) ?? null;

  // Rotadaki bölüm (#/vucut/yapi/kalp/sol-karincik): parçalar yüklenince seçilir.
  useEffect(() => {
    if (!routePart) return;
    const v = vessels.find((x) => x.key === routePart) ?? vessels.find((x) => !x.element && x.def?.key === routePart) ?? vessels.find((x) => x.def?.key === routePart);
    if (v) setPartKey(v.id);
  }, [routePart, vessels]);

  const focus = useMemo<Set<string> | null>(() => {
    if (structure) return new Set([structure]);
    if (system) return new Set(structuresOfSystem(system, body));
    if (focusTest) return new Set(highlights.keys());
    return null;
  }, [structure, system, focusTest, highlights, body]);
  // Kesit görünümünde basamağın düğümü bir bölüme karşılık geliyorsa (ör. brain.ventricles) o bölüm öne çıkar.
  const sectionPart = useMemo(() => {
    if (!section || !lv || !interiorStructure) return null;
    const labels = stageParts(interiorStructure, lv.stage.id, lv.stage.node, lv.def.organId);
    const ids = allParts.filter((p) => p.structure === interiorStructure && !!p.label && labels.includes(p.label)).map((p) => p.id);
    return ids.length ? new Set(ids) : null;
  }, [section, lv, interiorStructure, allParts]);
  // Bölüm iç dünyasında (burun, böbrek havuzu…) aynı yapının uzaktaki bölümleri çizilmez: burnun altında gırtlak asılı kalmasın
  const awayParts = useMemo(() => {
    const own = section && lv ? interiorParts(lv.def.organId) : [];
    if (!own.length || interiorStructure === 'heart') return null;
    const mine = allParts.filter((p) => p.structure === interiorStructure);
    const near = new Box3();
    for (const p of mine) if (own.includes(p.label ?? '')) near.union(p.box);
    if (near.isEmpty()) return null;
    near.expandByVector(near.getSize(new Vector3()).multiplyScalar(0.25));
    const out = mine.filter((p) => !own.includes(p.label ?? '') && !near.containsPoint(p.box.getCenter(new Vector3()))).map((p) => p.id);
    return out.length ? new Set(out) : null;
  }, [section, lv, interiorStructure, allParts]);
  /** Son gösterilen vücut görünümü kesit miydi; dalışın yöneleceği nokta. */
  const wasCut = useRef(false);
  const diveTo = useRef<Vector3 | null>(null);
  useEffect(() => {
    if (sceneKey === 'body') wasCut.current = sectionCut;
  }, [sceneKey, sectionCut]);
  // Kesitte dokunulan bölüm: aydınlanır, varsa akış yolu çizilir (kamera yerinde kalır).
  const [tapped, setTapped] = useState<{ structure: string; label: string | null } | null>(null);
  useEffect(() => setTapped(null), [lv?.def.organId, lv?.idx, section]);
  useEffect(() => {
    if (tapped === null && sceneKey === 'body') diveTo.current = null;
  }, [tapped, sceneKey]);
  const tappedParts = useMemo(() => {
    if (!section || !tapped) return null;
    return new Set(allParts.filter((p) => p.structure === tapped.structure && (tapped.label === null || p.label === tapped.label || !!regionDef(tapped.structure, tapped.label))).map((p) => p.id));
  }, [section, tapped, allParts]);
  const routes = useMemo(() => (sectionCut && tapped ? routesFor(tapped.structure, tapped.label, models.parts, body) : []), [sectionCut, tapped, models.parts, body]);
  const focusParts = useMemo(() => (part ? new Set(part.ids) : (tappedParts ?? sectionPart)), [part, tappedParts, sectionPart]);

  // Sonuçla ilişkili organlar belirgin; diğerleri soluk (genel görünüm ve sistem seviyesinde).
  const resultMode = resultFocus && highlights.size > 0 && !structure && !focusTest;
  const muted = useMemo<Set<string> | null>(() => {
    if (!resultMode) return null;
    return new Set([...boxes.keys()].filter((sid) => !highlights.has(sid)));
  }, [resultMode, boxes, highlights]);

  const isVisible = useCallback(
    (sid: string) => {
      if (!inBody(sid, body)) return false;
      // Odaktaki yapılar katmanı kapalı olsa da görünür (ör. CK → iskelet kasları).
      if (focus?.has(sid)) return true;
      return layerAllows(layers, sid);
    },
    [layers, body, focus],
  );

  const accent = shownInside
    ? INSIDE[shownInside].generic && fromStructure
      ? systemColor(structureById.get(fromStructure)?.systems[0])
      : systemColor(INSIDE[shownInside].system)
    : structure
      ? systemColor(structureById.get(structure)?.systems[0])
      : system
        ? systemColor(system)
        : focusTest
          ? systemColor(testByKey.get(focusTest)?.systems[0])
          : theme === 'light'
            ? '#0b8577'
            : '#37d6c4';

  /* ---------------------------------------------------------- kesit */
  const sectionClip = useMemo<Plane | null>(() => {
    if (!sectionCut || !interiorStructure || !lv) return null;
    // Bölüm iç dünyasında (ör. gırtlak) düzlem bölümün ortasından geçer; yoksa organın ortasından.
    const own = interiorParts(lv.def.organId);
    let b = boxes.get(interiorStructure);
    const boxOfParts = (labels: string[]) => {
      const pb = new Box3();
      for (const p of allParts) if (p.structure === interiorStructure && p.label && labels.includes(p.label)) pb.union(paired(interiorStructure, lv.def.organId) ? leftHalf(p) : p.box);
      return pb;
    };
    if (own.length) {
      const pb = boxOfParts(own);
      if (!pb.isEmpty()) b = pb;
    } else if (interiorStructure === 'breasts') {
      // Çift organda yandan kesit tek memenin ortasından geçer
      const one = new Box3();
      for (const p of allParts) if (p.structure === interiorStructure) one.union(leftHalf(p));
      if (!one.isEmpty()) b = one;
    }
    const at = own.length ? [] : stageParts(interiorStructure, lv.stage.id, lv.stage.node, lv.def.organId);
    return b ? sectionPlane(interiorStructure, b, at.length ? boxOfParts(at) : null, interiorOffset(lv.def.organId)) : null;
  }, [sectionCut, interiorStructure, boxes, lv, allParts]);
  // Basamaklar arasında düzlem atlamaz, yeni yerine kayar (PlaneSlide)
  const planeKind = sectionClip ? `${interiorStructure}|${body}|${sectionClip.normal.toArray().join()}` : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnız organ ya da kesit yönü değişince yeni düzlem
  const slidingPlane = useMemo(() => sectionClip?.clone() ?? null, [planeKind]);
  const clipPlane = useMemo<Plane | null>(() => {
    if (sectionClip) return slidingPlane;
    if (!clip.on) return null;
    const b = new Box3();
    for (const id of focus ?? boxes.keys()) {
      const bb = boxes.get(id);
      if (bb) b.union(bb);
    }
    if (b.isEmpty()) return null;
    const lo = b.min[clip.axis];
    const hi = b.max[clip.axis];
    const at = lo + (hi - lo) * (clip.axis === 'y' ? clip.at : 1 - clip.at);
    // Düzlemin önündeki (kameraya bakan) kısım kesilir: önden → z, yandan → x (kişinin solu), üstten → y
    const n = clip.axis === 'x' ? new Vector3(-1, 0, 0) : clip.axis === 'y' ? new Vector3(0, -1, 0) : new Vector3(0, 0, -1);
    return new Plane(n, at);
  }, [clip, focus, boxes, sectionClip, slidingPlane]);

  /* ---------------------------------------------------------- kamera */
  const controlsRef = useRef<CameraControlsImpl | null>(null);
  const cameraRef = useRef<PerspectiveCamera | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<{ right: number; bottom: number; top?: number }>({ right: 0, bottom: 0 });
  // İç dünyada üst çubuk + ölçek rayının yüksekliği: model onların altında kadrajlanır
  const headRef = useRef<HTMLDivElement>(null);
  const [headH, setHeadH] = useState(64);
  const [cardH, setCardH] = useState(0);
  // Telefonda vücut ekranının başlık satırı başın üstüne binmesin
  const coverTop = lv ? headH + (cardH > 60 ? cardH : 0) : (rootRef.current?.clientWidth ?? 0) > 0 && rootRef.current!.clientWidth < 768 ? 44 : 0;
  // Görünür alan: tuval boyutu + panelin kapattığı kısım (3B kadraj ekran oranına ve panele göre hesaplanır).
  const [cover, setCover] = useState({ right: 0, bottom: 0 });
  const [vp, setVp] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const on = () => setVp((v) => (v.width === el.clientWidth && v.height === el.clientHeight ? v : { width: el.clientWidth, height: el.clientHeight }));
    on();
    const ro = new ResizeObserver(on);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const worldView = useMemo<WorldView>(() => ({ width: Math.max(1, vp.width), height: Math.max(1, vp.height), right: cover.right, bottom: cover.bottom, top: coverTop }), [vp, cover, coverTop]);
  useEffect(() => {
    coverRef.current = { ...coverRef.current, top: coverTop };
  }, [coverTop]);
  /** Ekrana sığma denetimi için kadraja alınan nesnenin küresi (dünya koordinatı). */
  const subjectRef = useRef<{ center: [number, number, number]; radius: number } | null>(null);
  const onSubject = useCallback((sub: { center: [number, number, number]; radius: number } | null) => {
    subjectRef.current = sub;
  }, []);
  // Kamera denetimi sahne ağacında hazır olunca (Canvas içi ayrı çizilir) kamera işleri başlar.
  const [controlsReady, setControlsReady] = useState(false);
  const setControls = useCallback((c: CameraControlsImpl | null) => {
    controlsRef.current = c;
    setControlsReady(!!c);
  }, []);
  const [intro, setIntro] = useState(() => !introPlayed && route.name === 'body' && !route.structure && !route.system && !route.focus);

  const viewport = () => ({ width: rootRef.current?.clientWidth ?? 0, height: rootRef.current?.clientHeight ?? 0 });

  const unionBox = useCallback(
    (ids: Iterable<string>) => {
      const b = new Box3();
      for (const id of ids) {
        const bb = boxes.get(id);
        if (bb) b.union(bb);
      }
      return b.isEmpty() ? null : b;
    },
    [boxes],
  );

  const shotForLevel = useCallback((): Shot => {
    const cam = cameraRef.current;
    const c = controlsRef.current;
    if (!cam || !c) return OVERVIEW;
    if (part) {
      const b = new Box3();
      for (const p of allParts) if (part.ids.includes(p.id)) b.union(p.box);
      const pos = c.getPosition(new Vector3());
      const tgt = c.getTarget(new Vector3());
      const d = pos.sub(tgt).normalize();
      return frameBox(b, [(Math.atan2(d.x, d.z) * 180) / Math.PI, (Math.asin(Math.max(-1, Math.min(1, d.y))) * 180) / Math.PI], cam, 2.4, 0.02);
    }
    // Tüm vücuda yayılan yapılar (iskelet, kaslar, kol-bacak damarları): baştan ayağa kadraj
    const wholeBody = (b: Box3 | null) => !!b && b.max.y - b.min.y > 1.2;
    if (structure) {
      const b = unionBox([structure]);
      if (wholeBody(b)) return overviewShot(cam);
      if (section && b) {
        // Kesit: basamağın bölümü varsa ona yaklaşılır; yoksa her basamakta organın çevresinde biraz dönülür
        const [az, el] = sectionSpec(structure).view;
        if (sectionPart) {
          const pb = new Box3();
          for (const p of allParts) if (sectionPart.has(p.id)) pb.union(paired(structure, lv?.def.organId) ? leftHalf(p) : p.box);
          if (!pb.isEmpty()) return frameBox(pb, [az, el], cam, lv && interiorParts(lv.def.organId).length ? 1.05 : 1.7, 0.012);
        }
        const k = lv ? (lv.idx % 3) - 1 : 0;
        // Çift organda biri yakından gösterilir (öteki kenarda kalır): iki küçük organ yerine tek, okunur kesit
        let box = b;
        if (PAIRED.has(structure)) {
          const one = new Box3();
          for (const p of allParts) if (p.structure === structure) one.union(leftHalf(p));
          if (!one.isEmpty()) box = one;
        } else if (structure === 'uterus') {
          // Yanlara uzanan bağlar kadrajı küçültmesin
          const own = new Box3();
          for (const p of allParts) if (p.structure === structure && p.label !== 'ligaments') own.union(p.box);
          if (!own.isEmpty()) box = own;
        }
        return frameBox(box, [az + k * 12, el + Math.abs(k) * 4], cam, 1.01, 0.007);
      }
      return b ? frameBox(b, ORGANS[structure]?.view ?? [0, 5], cam, 1.45) : OVERVIEW;
    }
    if (system) {
      const b = unionBox(structuresOfSystem(system, body));
      if (wholeBody(b)) return overviewShot(cam);
      return b ? frameBox(b, [0, 6], cam, 1.05) : OVERVIEW;
    }
    if (focusTest) {
      const b = unionBox(highlights.keys());
      if (wholeBody(b)) return overviewShot(cam);
      return b ? frameBox(b, [0, 6], cam, 1.15) : overviewShot(cam);
    }
    return overviewShot(cam);
  }, [part, structure, system, focusTest, highlights, unionBox, allParts, body, section, sectionPart, lv]);

  // Odaktaki yapıların modeli yüklendi mi? (yüklenince bir kez yeniden kadrajla)
  const focusReady = useMemo(() => {
    const ids = structure ? [structure] : system ? structuresOfSystem(system, body) : focusTest ? [...highlights.keys()] : [];
    return ids.map((id) => (boxes.has(id) ? 1 : 0)).join('');
  }, [structure, system, focusTest, highlights, boxes, body]);

  const frame = useCallback(
    (animate: boolean) => {
      const c = controlsRef.current;
      const cam = cameraRef.current;
      if (!c || !cam) return;
      const raw = shotForLevel();
      // Panelin kapattığı alan hesaba katılır: model görünür alana sığar (telefonda alttan panel, dikey ekran).
      const k = coverFactor(cam, viewport(), coverRef.current);
      const t = new Vector3(...raw.target);
      const shot = { position: t.clone().add(new Vector3(...raw.position).sub(t).multiplyScalar(k)).toArray() as Shot['position'], target: raw.target };
      c.minDistance = 0.02;
      c.maxDistance = 6;
      void applyShot(c, shot, animate);
      void panelOffset(c, cam, viewport(), coverRef.current, animate, shotDistance(shot));
    },
    [shotForLevel],
  );

  // İç dünyadan vücuda dönüşte kamera organın içinden başlar ve geri çekilerek organı kadrajlar (ters yön).
  const prevShown = useRef(shownKey);
  useEffect(() => {
    const was = prevShown.current;
    prevShown.current = shownKey;
    if (shownKey !== 'body' || sceneKey !== 'body' || intro || !controlsReady) return;
    const c = controlsRef.current;
    const b = structure ? boxes.get(structure) : undefined;
    // İç dünya sahnesi (ayrı R3F ağacı) görüş açısını geri almadan önce kadrajlanabilir: vücudun açısı burada kesinleşir.
    const cam = cameraRef.current;
    if (cam && cam.fov !== WORLD_FOV.body) {
      cam.fov = WORLD_FOV.body;
      cam.updateProjectionMatrix();
    }
    if (was !== 'body' && c && b) {
      const center = b.getCenter(new Vector3());
      const r = Math.max(0.02, b.getBoundingSphere(new Sphere()).radius);
      const d = direction(...(ORGANS[structure!]?.view ?? [0, 5]));
      const eye = center.clone().addScaledVector(d, r * 0.1);
      void c.setFocalOffset(0, 0, 0, false);
      void c.setLookAt(eye.x, eye.y, eye.z, center.x - d.x * r, center.y - d.y * r, center.z - d.z * r, false);
    }
    frame(!reducedMotion);
    // focusReady: model geldiğinde tekrar kadrajla; frame her render'da yeni olduğundan bağımlılıkta yok.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownKey, structure, system, focusTest, partKey, focusReady, intro, reducedMotion, controlsReady, body, vp.width, vp.height, detached, section, lv?.def.organId, lv?.idx, coverTop]);

  // "İçine gir": kamera organa yaklaşır ve içine dalar; perde bu hareketin sonunda kapanır (SceneDirector delay).
  useEffect(() => {
    if (shownKey !== 'body' || sceneKey === 'body' || !controlsReady) return;
    const c = controlsRef.current;
    const b = structure ? boxes.get(structure) : undefined;
    if (!c || !b) return;
    if (wasCut.current) {
      // Kesitten derine: kamera kesit yüzünün önünde kalır (düzlemi geçince organ görünmez olurdu), seçili noktaya yaklaşır
      const cam = cameraRef.current;
      const at = diveTo.current ?? c.getTarget(new Vector3());
      const dist = c.distance * 0.4;
      const eye = at.clone().addScaledVector(c.getPosition(new Vector3()).sub(c.getTarget(new Vector3())).normalize(), dist);
      c.smoothTime = reducedMotion ? 0.15 : 0.5;
      if (cam) void panelOffset(c, cam, viewport(), coverRef.current, true, dist);
      void c.setLookAt(eye.x, eye.y, eye.z, at.x, at.y, at.z, true);
      return;
    }
    const center = b.getCenter(new Vector3());
    const r = Math.max(0.02, b.getBoundingSphere(new Sphere()).radius);
    const d = c.getPosition(new Vector3()).sub(c.getTarget(new Vector3())).normalize();
    const eye = center.clone().addScaledVector(d, r * 0.08);
    c.smoothTime = reducedMotion ? 0.15 : 0.62;
    void c.setFocalOffset(0, 0, 0, true);
    void c.setLookAt(eye.x, eye.y, eye.z, center.x - d.x * r, center.y - d.y * r, center.z - d.z * r, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneKey, shownKey, controlsReady]);

  // Doğrudan iç dünya adresi: organın modeli yüklenip kadrajlanınca kısa bir an gösterilir, sonra dalış başlar.
  const organLoaded = !!interiorStructure && boxes.has(interiorStructure);
  useEffect(() => {
    if (diveOk || !lv) return;
    const fallback = window.setTimeout(() => setDiveOk(true), 7000);
    if (!organLoaded || !controlsReady || intro) return () => window.clearTimeout(fallback);
    const t = window.setTimeout(() => setDiveOk(true), reducedMotion ? 200 : 1100);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(fallback);
    };
  }, [diveOk, lv, organLoaded, controlsReady, intro, reducedMotion]);

  // Açılış: uzaktan yavaşça yaklaş (atlanabilir)
  const bodyLoaded = models.loaded.has('body');
  useEffect(() => {
    if (!intro || !bodyLoaded || !controlsReady) return;
    const c = controlsRef.current;
    if (!c) return;
    introPlayed = true;
    void applyShot(c, INTRO_START, false);
    c.smoothTime = reducedMotion ? 0.3 : 1.5;
    const t1 = window.setTimeout(() => void applyShot(c, cameraRef.current ? overviewShot(cameraRef.current) : OVERVIEW, true), 120);
    const t2 = window.setTimeout(() => endIntro(), reducedMotion ? 400 : 3200);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intro, bodyLoaded, controlsReady]);

  const endIntro = () => {
    const c = controlsRef.current;
    if (c) c.smoothTime = 0.55;
    introPlayed = true;
    setIntro(false);
  };

  const shownKeyRef = useRef(shownKey);
  shownKeyRef.current = shownKey;
  const onCover = useCallback((next: { right: number; bottom: number }) => {
    coverRef.current = { ...next, top: coverRef.current.top };
    setCover((p) => (p.right === next.right && p.bottom === next.bottom ? p : next));
    const c = controlsRef.current;
    const cam = cameraRef.current;
    // İçeri-gir sahnelerinde kamera damarın/dokunun içinde; yana kaydırmak onu dışarı taşır.
    // Doku/hücre sahnelerinde (in:) ise nesne panelin arkasında kalmasın diye odak kaydırılır.
    if (c && cam && (shownKeyRef.current === 'body' || shownKeyRef.current.startsWith('in:'))) void panelOffset(c, cam, viewport(), coverRef.current, true);
  }, []);
  // Alan boyu değişince (üst çubuk belirir/gizlenir, telefon döner) nesne görünür kısmın ortasında kalsın.
  useEffect(() => {
    if (!vp.height || !(shownKeyRef.current === 'body' || shownKeyRef.current.startsWith('in:'))) return;
    const t = window.setTimeout(() => {
      const c = controlsRef.current;
      const cam = cameraRef.current;
      if (c && cam) void panelOffset(c, cam, vp, coverRef.current, true);
    }, 60);
    return () => window.clearTimeout(t);
  }, [vp]);

  const onView = (v: ViewName) => {
    const c = controlsRef.current;
    if (!c) return;
    const [az, el] = PRESETS[v];
    const dir = direction(az, el);
    void c.rotateTo(Math.atan2(dir.x, dir.z), Math.acos(dir.y), true);
  };
  const onZoom = (d: 1 | -1) => void controlsRef.current?.dolly(controlsRef.current.distance * 0.28 * d, true);
  const onReset = () => (shownKey === 'body' ? frame(true) : controlsRef.current?.reset(true));

  /* ---------------------------------------------------------- etkileşim */
  const tooltipRef = useRef<HTMLDivElement>(null);
  const onHover = useCallback(
    (p: PointerInfo | null) => {
      const el = tooltipRef.current;
      const root = rootRef.current;
      if (!el || !root) return;
      if (!p) {
        el.style.display = 'none';
        root.style.cursor = '';
        return;
      }
      root.style.cursor = 'pointer';
      const s = structureById.get(p.structure);
      // Odaktaki organda bölüm adı, diğerlerinde organ adı
      const name =
        p.label && p.structure === structure ? (p.element ? elementLabel(p.element) : (partLabel(p.structure, p.label) ?? p.label)) : (s?.nameTr ?? p.structure);
      const h = highlights.get(p.structure);
      el.textContent = h ? `${name} · ${h.tests.map((t) => highlightName(t)).join(', ')} ${h.status === 'high' ? '▲' : h.status === 'low' ? '▼' : ''}` : name;
      const r = root.getBoundingClientRect();
      const x = Math.min(p.x - r.left + 14, r.width - 200);
      const y = Math.max(8, p.y - r.top + 16);
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.display = 'block';
    },
    [highlights, structure],
  );

  const onPick = useCallback(
    (p: PickInfo) => {
      if (tooltipRef.current) tooltipRef.current.style.display = 'none';
      if (intro) endIntro();
      const point = p.point ?? [0, 0, 0];
      if (section) {
        const box = rawBoxes.get(p.structure);
        const label = p.structure === structure ? (p.label ?? (box ? regionAt(p.structure, box, new Vector3(...point)) : null)) : null;
        setTapped((t) => (t && t.structure === p.structure && t.label === label ? null : { structure: p.structure, label }));
        return;
      }
      if (structure && p.structure === structure && p.label) {
        const group = vessels.find((v) => v.ids.includes(p.partId));
        setPartKey(group?.id ?? null);
        setCloud({ structure, partId: group?.id ?? null, point });
        return;
      }
      setCloud({ structure: p.structure, partId: null, point });
      if (p.structure !== structure) go({ name: 'body', structure: p.structure });
    },
    [structure, vessels, intro, section, rawBoxes],
  );

  const projectToNdc = (sid: string | undefined): [number, number] => {
    const cam = cameraRef.current;
    const b = sid ? boxes.get(sid) : null;
    if (!cam || !b) return [0, 0];
    const v = b.getCenter(new Vector3()).project(cam);
    return [Math.max(-1, Math.min(1, v.x)), Math.max(-1, Math.min(1, v.y))];
  };

  const enter = (scene: string, from?: string, m?: SimulationMode) => {
    setCloud(null);
    setOrigin(projectToNdc(from ?? structure));
    go({ name: 'simulation', id: scene, from: from ?? structure, mode: m });
  };

  const goUp = useCallback(() => {
    if (cloud) return setCloud(null);
    if (lv) {
      const back = levelActions(lv).find((a) => a.id === 'back');
      return go(back?.to ? routeOf(lv.def, back.to) : { name: 'body' });
    }
    if (shownInside || inside) return go(fromStructure ? { name: 'body', structure: fromStructure } : { name: 'body' });
    if (partKey) return setPartKey(null);
    if (structure) {
      const sys = structureById.get(structure)?.systems[0];
      return go(sys && sys !== 'integumentary' && sys !== 'hematologic' ? { name: 'body', system: sys } : { name: 'body' });
    }
    if (system || focusTest) return go({ name: 'body' });
  }, [cloud, lv, shownInside, inside, fromStructure, partKey, structure, system, focusTest]);

  const hideCurrent = useCallback(() => {
    if (!structure) return;
    setHidden((h) => new Set(h).add(structure));
    setCloud(null);
    go({ name: 'body' });
  }, [structure]);

  const hasInner = !!structure && vessels.some((v) => v.def?.inner);

  /* ---------------------------------------------------------- klavye */
  const keyState = useRef({ goUp, hideCurrent, onReset, onView, onZoom, structure, hasInner, shownKey, body, switchBody, immersive });
  keyState.current = { goUp, hideCurrent, onReset, onView, onZoom, structure, hasInner, shownKey, body, switchBody, immersive };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable)) return;
      const k = keyState.current;
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (helpOpen) return setHelpOpen(false);
        if (k.immersive) return setImmersive(false);
        if (searchOpen) return;
        if (layersOpen) setLayersOpen(false);
        else k.goUp();
        return;
      }
      if (searchOpen || helpOpen) return;
      if (e.key === '/') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (e.key === '?') return setHelpOpen(true);
      if (e.key === 'f' || e.key === 'F') return setImmersive(!k.immersive);
      if (k.shownKey !== 'body') return;
      switch (e.key) {
        case 'i':
        case 'I':
          if (k.structure) setIsolate((v) => !v);
          break;
        case 'h':
          k.hideCurrent();
          break;
        case 'd':
        case 'D':
          if (k.structure) setDetached((v) => !v);
          break;
        case 'H':
          setHidden(new Set());
          break;
        case 'x':
        case 'X':
          setClip((c) => ({ ...c, on: !c.on }));
          break;
        case '[':
          setClip((c) => ({ ...c, on: true, at: Math.max(0, c.at - 0.04) }));
          break;
        case ']':
          setClip((c) => ({ ...c, on: true, at: Math.min(1, c.at + 0.04) }));
          break;
        case 't':
        case 'T':
          if (k.hasInner) setInnerView((v) => !v);
          break;
        case 'l':
        case 'L':
          setLayersOpen((v) => !v);
          break;
        case 'r':
        case 'R':
          k.onReset();
          break;
        case 'g':
        case 'G':
          k.switchBody(k.body === 'male' ? 'female' : 'male');
          break;
        case '1':
          k.onView('front');
          break;
        case '2':
          k.onView('back');
          break;
        case '3':
          k.onView('left');
          break;
        case '4':
          k.onView('right');
          break;
        case '+':
        case '=':
          k.onZoom(1);
          break;
        case '-':
          k.onZoom(-1);
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [layersOpen, searchOpen, helpOpen]);

  /* ---------------------------------------------------------- gezinme yolu */
  const crumbs: Crumb[] = [{ label: body === 'female' ? 'İnsan · Kadın' : 'İnsan · Erkek', onClick: () => go({ name: 'body' }) }];
  if (lv) {
    // Vücut › Sistem › Organ › İçerisi › geçilen basamaklar (duvara geçince: … › İçerisi › Duvar › Mukoza)
    const sys = (structure ? structureById.get(structure)?.systems[0] : undefined) ?? (systemById.has(lv.def.system as SystemId) ? (lv.def.system as SystemId) : undefined);
    if (sys && systemById.get(sys)) crumbs.push({ label: systemById.get(sys)!.nameTr, onClick: () => go({ name: 'body', system: sys }) });
    for (const c of levelCrumbs(lv)) crumbs.push({ label: c.label, onClick: c.to ? () => go(routeOf(lv.def, c.to!)) : undefined });
  } else if (shownInside) {
    const sc = INSIDE[shownInside];
    const from = fromStructure;
    const sys = from ? structureById.get(from)?.systems[0] : sc.system;
    if (sys && systemById.get(sys)) crumbs.push({ label: systemById.get(sys)!.nameTr, onClick: () => go({ name: 'body', system: sys }) });
    if (from) crumbs.push({ label: structureById.get(from)!.nameTr, onClick: () => go({ name: 'body', structure: from }) });
    crumbs.push({ label: sc.tissue, onClick: () => insideActions.select(null) });
    if (insideState?.selected) crumbs.push({ label: INSIDE_CONTENT[shownInside].objects[insideState.selected]?.name ?? sc.cell });
    else if (insideState && insideState.stage > 0) crumbs.push({ label: INSIDE_CONTENT[shownInside].stages[insideState.stage]!.title });
  } else if (focusTest) {
    crumbs.push({ label: `Tahlil · ${testByKey.get(focusTest)!.nameTr}` });
  } else if (system) {
    crumbs.push({ label: systemById.get(system)!.nameTr });
  } else if (structure) {
    const sys = structureById.get(structure)?.systems[0];
    if (sys) crumbs.push({ label: systemById.get(sys)!.nameTr, onClick: () => go({ name: 'body', system: sys }) });
    crumbs.push({ label: structureById.get(structure)!.nameTr, onClick: () => setPartKey(null) });
    if (part) crumbs.push({ label: part.label });
  }

  const SceneComp = shownInside ? SCENES[shownInside] : undefined;

  // İç dünya seviyesinin doku/hücre sahnesi (in:<sahne>): durum seviyeden türetilir (aşama = kamera çekimi).
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => setPicked(null), [lv?.def.organId, lv?.idx]);
  const lvScene = shownLv?.scene.kind === 'inside' ? shownLv.scene : null;
  const LvComp = lvScene ? SCENES[lvScene.id] : undefined;
  // Zaman çubuğu: sahnenin süreci bölümlere ayrılır; kaydırınca sahne o ana gider.
  const timeline = useMemo(() => (lvScene ? timelineOf(lvScene.id) : null), [lvScene]);
  const scrub = useRef<SimScrub>({ time: null, beat: null, redraw: () => undefined });
  const [segment, setSegment] = useState<{ i: number; touched: boolean } | null>(null);
  const [tlPlaying, setTlPlaying] = useState(!reducedMotion);
  useEffect(() => setSegment(null), [lv?.def.organId, lv?.idx]);
  const onSegment = useCallback((i: number, touched: boolean) => setSegment({ i, touched }), []);
  const live = timeline && segment && (timeline.kind === 'beat' || segment.touched) ? timeline.segments[segment.i] : undefined;
  const lvStage = live?.stage ?? lvScene?.stage ?? 0;
  const lvPlaying = timeline ? tlPlaying : !reducedMotion;
  // Panel payı kameranın uzaklığına göredir: aynı sahnede yakın bir çekime geçilince (ör. nöron → sinaps) yeniden
  // hesaplanır; yoksa uzak çekimin payı yakında nesneyi ekranın dışına iter.
  const lvDepth = lvScene?.depth ?? 0;
  useEffect(() => {
    if (!shownKey.startsWith('in:')) return;
    const t = window.setTimeout(() => {
      const c = controlsRef.current;
      const cam = cameraRef.current;
      if (c && cam) void panelOffset(c, cam, { width: rootRef.current?.clientWidth ?? 0, height: rootRef.current?.clientHeight ?? 0 }, coverRef.current, true);
    }, 60);
    return () => window.clearTimeout(t);
  }, [shownKey, lvStage, lvDepth]);
  const lvState = useMemo<InsideState | null>(
    () => (lvScene ? { scene: lvScene.id, stage: lvStage, playing: lvPlaying, speed: 1, auto: false, selected: picked ?? (lvStage === lvScene.stage ? lvScene.selected : null), view: 'typical', process: lvStage > 0 } : null),
    [lvScene, lvStage, lvPlaying, picked],
  );
  const lvParams = useMemo(() => (lvScene ? personalFor(lvScene.id, interp, INSIDE_CONTENT[lvScene.id].tests, structure).typical : {}), [lvScene, interp, structure]);
  const lvActions = useMemo(() => (lv ? levelActions(lv) : []), [lv]);
  const backAction = lvActions.find((a) => a.id === 'back');
  const [pathOpen, setPathOpen] = useState(false);
  useEffect(() => setPathOpen(false), [lv?.def.organId, lv?.idx]);
  const tapRoutes = useMemo(() => !!interiorStructure && sectionCut && routesFor(interiorStructure, null, models.parts, body).length > 0, [interiorStructure, sectionCut, models.parts, body]);
  const lvPersonal = useMemo(() => (lv ? stagePersonal(lv.stage, health) : null), [lv, health]);
  const lvProv = lv ? interiorProvenance(lv.def, health) : null;
  const lvLabel = lvProv?.personal3D ? 'Organ: senin görüntünden · içerisi eğitimsel' : 'Eğitimsel · Temsili anatomi';
  // Organ kişinin BT/MR serisinden gerçek maskeyle bölütlendiyse: "Senin görüntünden oluşturuldu." (iç seviyeler eğitimsel)
  const lvPersonal3D = lvProv?.personal3D
    ? {
        label: lvProv.organLabel,
        detail: `${lvProv.structures.map((x) => `${x.name}${x.localization.kind === 'volume' ? ` · ${x.localization.volumeMl.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} mL` : ''}`).join(' · ')}. Organın kendisi senin serinden; içerideki seviyeler (lobül, nefron, villus…) eğitimseldir.`,
        onOpen: () => go({ name: 'personalOrgan', id: lv!.def.organId }),
      }
    : null;
  const busy = phase !== 'idle' || holding;

  /* ---------------------------------------------------------- etiketler, ölçek, dalış */
  const bus = useLabelBus();
  const realParts = useRef(new Set<string>());
  realParts.current = realStructures;
  /** Sahnedeki nesne anahtarı → etiket anahtarı (vücut parçası: bölüm ya da bütün organ). */
  const translateKey = useCallback(
    (raw: string): string | null => {
      if (!raw.startsWith('part:')) return raw;
      const [st, label] = raw.slice(5).split('|') as [string, string];
      if (structure) return st !== structure ? (section ? `s:${st}` : null) : label ? `p:${st}|${label}` : `s:${st}`;
      return system ? `s:${st}` : null;
    },
    [structure, system, section],
  );
  const labelScene = shownInside ?? lvScene?.id ?? null;
  const labelText = useCallback(
    (key: string): LabelText | null => {
      if (key.startsWith('p:')) {
        const [st, label] = key.slice(2).split('|') as [string, string];
        return partText(st, label);
      }
      if (key.startsWith('s:')) {
        const s = structureById.get(key.slice(2));
        return s ? { name: s.nameTr.replace(/ \(şematik\)$/i, ''), text: wholeText(s.id) } : null;
      }
      return labelScene ? objectText(labelScene, key) : worldText(key);
    },
    [labelScene],
  );
  const [worldPick, setWorldPick] = useState<string | null>(null);
  useEffect(() => setWorldPick(null), [lv?.def.organId, lv?.idx, shownKey]);
  const [bodyPick, setBodyPick] = useState<string | null>(null);
  useEffect(() => setBodyPick(null), [structure, system, body, partKey, route.name]);
  const onLabel = (key: string) => {
    diveTo.current = bus.anchors.get(key)?.world.clone() ?? null;
    if (key.startsWith('p:') || key.startsWith('s:')) {
      const [st, label = null] = key.slice(2).split('|') as [string, string | undefined];
      if (section) return setTapped((t) => (t && t.structure === st && t.label === label ? null : { structure: st, label }));
      return setBodyPick((k) => (k === key ? null : key));
    }
    if (shownInside) return insideActions.select(insideState?.selected === key ? null : key);
    if (lvScene) return setPicked((k) => (k === key ? null : key));
    setWorldPick((k) => (k === key ? null : key));
  };
  /** Vücut görünümünde açılan yazıya dokunma: organa ya da bölümün ayrıntısına gider. */
  const openLabel = (key: string) => {
      const [st, label = null] = key.slice(2).split('|') as [string, string | undefined];
      setBodyPick(null);
      if (st !== structure) return go({ name: 'body', structure: st });
      const g = vessels.find((v) => !v.element && v.ids.some((id) => allParts.some((p) => p.id === id && p.label === label))) ?? vessels.find((v) => v.def?.key === label);
      setPartKey((k) => (g && k !== g.id ? g.id : null));
      const a = bus.anchors.get(key);
      if (a) setCloud({ structure: st, partId: g?.id ?? null, point: a.world.toArray() as [number, number, number] });
  };
  const labelSelected = section ? (tapped ? (tapped.label ? `p:${tapped.structure}|${tapped.label}` : `s:${tapped.structure}`) : null) : shownKey === 'body' ? bodyPick : shownInside ? (insideState?.selected ?? null) : lvScene ? picked : worldPick;
  // Basamağın konusu olan bölüm/nesne etiketlerde önce gelir.
  const stageKeys = useMemo(() => {
    const out = new Set<string>();
    if (section && lv && interiorStructure) for (const l of stageParts(interiorStructure, lv.stage.id, lv.stage.node, lv.def.organId)) out.add(`p:${interiorStructure}|${l}`);
    if (lvState?.selected) out.add(lvState.selected);
    const sc = shownLv?.scene;
    if (sc?.kind === 'interior' && sc.focus.startsWith('path:') && shownLv?.def.interiorScene.kind === 'pathway') out.add(`station:${shownLv.def.interiorScene.signal}:${sc.focus.slice(5)}`);
    if (sc?.kind === 'wall' && sc.highlight !== undefined) out.add(`layer:${shownLv?.def.wallLayers?.[sc.highlight]?.name ?? ''}`);
    return out;
  }, [section, lv, interiorStructure, lvState?.selected, shownLv]);
  const labelWeight = useCallback((k: string) => (stageKeys.has(k) ? 3 : k.startsWith('s:') && structure ? -0.25 : 0), [stageKeys, structure]);
  const pickedInfo = useMemo<{ name: string; text: string } | null>(() => {
    if (section && tapped) {
      const t = tapped.label ? partText(tapped.structure, tapped.label) : null;
      const def = tapped.label ? (regionDef(tapped.structure, tapped.label) ?? partDef(tapped.structure, tapped.label)) : undefined;
      const s = structureById.get(tapped.structure);
      if (t) return { name: t.name, text: def?.info ?? t.text };
      return s ? { name: s.nameTr, text: s.blurb } : null;
    }
    if (picked && lvScene) return INSIDE_CONTENT[lvScene.id].objects[picked] ?? null;
    if (worldPick && shownKey.startsWith('ic:')) return worldText(worldPick);
    return null;
  }, [section, tapped, picked, lvScene, worldPick, shownKey]);
  const unpick = () => {
    setTapped(null);
    setPicked(null);
    setWorldPick(null);
  };

  const lvOrgan = lv?.def.organId;
  // Organın gerçek boyu: 3B modelin en uzun kenarı (model metre ölçeğindedir)
  const organSize = useMemo(() => {
    const whole = interiorStructure ? rawBoxes.get(interiorStructure) : undefined;
    if (!whole || !interiorStructure) return 0.1;
    // Bölüm iç dünyasında (mesane, soluk borusu…) o bölümün, çift organda birinin boyu
    const own = lvOrgan ? interiorParts(lvOrgan) : [];
    const one = new Box3();
    for (const p of allParts) {
      if (p.structure !== interiorStructure || (own.length ? !own.includes(p.label ?? '') : p.label === 'ligaments')) continue;
      one.union(paired(interiorStructure, lvOrgan) ? leftHalf(p) : p.box);
    }
    const b = one.isEmpty() ? whole : one;
    const v = b.getSize(new Vector3());
    return Math.max(0.005, v.x, v.y, v.z);
  }, [interiorStructure, rawBoxes, allParts, lvOrgan]);
  /** Kameranın en son yerleştiği iç dünya seviyesi (dalışın başladığı yer). */
  const settled = useRef<LevelView | null>(null);
  useEffect(() => {
    if (!busy && sceneKey === shownKey) settled.current = lv;
  }, [busy, sceneKey, shownKey, lv]);
  // İki parmağı kapatmak: kadrajdan yeterince uzaklaşınca bir üst seviyeye çıkar (dalış ekranındaki ipucu)
  const framed = useRef(0);
  useEffect(() => {
    framed.current = 0;
    if (busy || !lv) return;
    const t = window.setTimeout(() => (framed.current = controlsRef.current?.distance ?? 0), 1300);
    return () => window.clearTimeout(t);
  }, [busy, lv, section, shownKey]);
  const pinch = useRef<{ d: number; done: boolean } | null>(null);
  const pinchLive = useRef({ on: false, up: goUp });
  pinchLive.current = { on: !!lv && !busy && !immersive, up: goUp };
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const span = (e: TouchEvent) => Math.hypot(e.touches[0]!.clientX - e.touches[1]!.clientX, e.touches[0]!.clientY - e.touches[1]!.clientY);
    const start = (e: TouchEvent) => {
      pinch.current = e.touches.length === 2 && pinchLive.current.on ? { d: span(e), done: false } : null;
    };
    const move = (e: TouchEvent) => {
      const p = pinch.current;
      const c = controlsRef.current;
      if (!p || p.done || !c || e.touches.length !== 2 || !framed.current || p.d < 60) return;
      const far = c.distance >= Math.min(framed.current * 1.7, c.maxDistance * 0.97);
      if (span(e) / p.d < 0.6 && far) {
        p.done = true;
        pinchLive.current.up();
      }
    };
    const end = () => (pinch.current = null);
    const opt = { capture: true, passive: true };
    el.addEventListener('touchstart', start, opt);
    el.addEventListener('touchmove', move, opt);
    el.addEventListener('touchend', end, opt);
    el.addEventListener('touchcancel', end, opt);
    return () => {
      el.removeEventListener('touchstart', start, opt);
      el.removeEventListener('touchmove', move, opt);
      el.removeEventListener('touchend', end, opt);
      el.removeEventListener('touchcancel', end, opt);
    };
  }, []);
  const markerRef = useRef<HTMLSpanElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const zoomRef = useRef<HTMLSpanElement>(null);
  const railView = lv ?? (phase !== 'idle' ? settled.current : null);
  const nodes = useMemo(() => (railView ? railNodes(railView, organSize) : []), [railView, organSize]);
  const railAt = lv ? railIndex(lv, nodes) : railView ? 1 : 0;
  const from = settled.current;
  const sizeNow = (v: LevelView | null) => (v ? sizeOf(v, organSize) : organSize);
  const insideSize = inside ? fieldOf(inside.scene) : 0;
  const dive = useRef({ a: 0, b: 0, za: 1, zb: 1, last: 1 });
  if (phase === 'idle') {
    const base = structure || lv ? organSize : BODY_SIZE;
    dive.current = {
      a: from && lv && from.def === lv.def ? railIndex(from, nodes) : 1,
      b: railAt,
      za: Math.max(1, base / (shownInside ? fieldOf(shownInside) : sizeNow(from))),
      zb: Math.max(1, base / (inside ? insideSize : sizeNow(lv))),
      last: nodes.length - 1,
    };
  }
  const onProgress = (u: number) => {
    const d = dive.current;
    const e = u * u * (3 - 2 * u);
    const at = (railPosition(d.a, d.b, e) / Math.max(1, d.last)) * 100;
    if (markerRef.current) markerRef.current.style.left = `${at}%`;
    if (fillRef.current) fillRef.current.style.width = `${at}%`;
    if (zoomRef.current) zoomRef.current.textContent = formatZoom(Math.exp(Math.log(d.za) + (Math.log(d.zb) - Math.log(d.za)) * e));
  };
  const diving = phase !== 'idle' && !reducedMotion && !immersive;
  const diveTitle = inside ? INSIDE[inside.scene].title : lv ? (lv.idx === 0 ? lv.def.name : shortTitle(lv.stage)) : structure ? structureById.get(structure)!.nameTr : 'Vücut';
  const diveText = inside && !lv ? passText(null, { scene: { kind: 'inside', id: inside.scene, stage: 0, selected: null, depth: 0 }, level: 'tissue' } as unknown as LevelView, dir) : passText(from, lv, dir);

  // Üst çubuk ve ölçek rayının kapladığı yükseklik (etiketler altından başlar)
  useEffect(() => {
    const el = headRef.current;
    if (!el) return;
    const on = () => setHeadH(Math.round(el.getBoundingClientRect().height));
    on();
    const ro = new ResizeObserver(on);
    ro.observe(el);
    return () => ro.disconnect();
  }, [immersive]);
  const phone = vp.width < 768 || (vp.height > 0 && vp.height <= 520); // yatay tutulan telefon da telefondur
  /** Araçlarla değiştirilmiş görünüm (telefonda tek dokunuşla eski hâline döner). */
  const viewChanged = clip.on || hidden.size > 0 || (!!structure && (isolate || detached || innerView));
  const resetTools = () => {
    setClip((c) => ({ ...c, on: false }));
    setHidden(new Set());
    setIsolate(false);
    setDetached(false);
    setInnerView(false);
  };
  const labelTop = headH + 8;
  const center: [number, number] = [(vp.width - cover.right) / 2 / Math.max(1, vp.width), 1 - (vp.height - cover.bottom + coverTop) / 2 / Math.max(1, vp.height)];

  /* ---------------------------------------------------------- sonucun organın üstünde */
  const cardLabs = useMemo<LabObservation[]>(() => {
    if (!lv) return [];
    const list = lv.idx === 0 ? interiorPersonal(lv.def, health) : (lvPersonal?.labs ?? []);
    const rank = (l: LabObservation) => (l.critical ? 0 : l.status === 'high' || l.status === 'low' ? 1 : l.status === 'normal' ? 2 : 3);
    return [...list].sort((x, y) => rank(x) - rank(y));
  }, [lv, health, lvPersonal]);
  const [cardOpen, setCardOpen] = useState<boolean | null>(null);
  const [cardIdx, setCardIdx] = useState(0);
  useEffect(() => setCardIdx(0), [lv?.def.organId, lv?.idx]);
  // Dokunmadıkça yalnız organın ilk görünümünde açık; diğer seviyelerde küçük düğme.
  const showCard = cardLabs.length > 0 && (cardOpen ?? (lv?.idx === 0 && vp.height >= 720));
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return setCardH(0);
    const on = () => setCardH(Math.round(el.getBoundingClientRect().height));
    on();
    const ro = new ResizeObserver(on);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showCard, cardLabs.length, busy, immersive]);
  // Ekrana sığma denetimi: vücut seviyesinde odaktaki organın küresi (iç dünyada sahne kendisi bildirir).
  if (shownKey === 'body') {
    // Kesit basamağında kamera bölüme (ör. kapak) yaklaşır: kadraj o bölümün küresidir.
    let b = structure ? boxes.get(structure) : undefined;
    if (sectionPart) {
      const pb = new Box3();
      for (const p of allParts) if (sectionPart.has(p.id)) pb.union(structure && paired(structure, lvOrgan) ? leftHalf(p) : p.box);
      if (!pb.isEmpty()) b = pb;
    } else if (section && structure && PAIRED.has(structure)) {
      // Çift organın kesitinde kadraj tek organa kurulur
      const one = new Box3();
      for (const p of allParts) if (p.structure === structure) one.union(leftHalf(p));
      if (!one.isEmpty()) b = one;
    }
    const sp = b ? b.getBoundingSphere(new Sphere()) : null;
    subjectRef.current = sp ? { center: sp.center.toArray() as [number, number, number], radius: sp.radius } : null;
  } else if (shownKey.startsWith('in:') || shownKey.startsWith('inside:')) subjectRef.current = null;
  const personal = useMemo(
    () => (shownInside ? personalFor(shownInside, interp, INSIDE_CONTENT[shownInside].tests, fromStructure) : null),
    [shownInside, interp, fromStructure],
  );
  const sceneParams = personal ? (insideState?.view === 'typical' ? personal.typical : personal.params) : {};
  const ready = shownInside ? INSIDE[shownInside].ready && !!SceneComp : true;

  /* ---------------------------------------------------------- bilgi bulutu */
  const cloudData = useMemo<CloudData | null>(() => {
    if (!cloud) return null;
    const s = structureById.get(cloud.structure);
    if (!s) return null;
    const cloudPart = cloud.partId ? vessels.find((v) => v.id === cloud.partId) : null;
    const h = highlights.get(cloud.structure);
    const findings = interp.findings.filter((f) => f.structures.includes(cloud.structure));
    const abnormal = findings.filter((f) => f.status === 'high' || f.status === 'low');
    const insides = insidesOf(cloud.structure);
    const scene = insides[0];
    const interior = interiorForStructure(cloud.structure, cloudPart?.def?.key);
    const enterInterior = interior ? { key: 'icine-gir', label: 'İçine gir', sub: interior.name, primary: true, onClick: () => (setCloud(null), go({ name: 'interior', id: interior.organId })) } : null;
    const imaging = studies ? studiesForStructure(cloud.structure, studies) : [];
    const openPanel = (tab: OrganTab) => {
      setCloud(null);
      setPanelTab((p) => ({ tab, n: (p?.n ?? 0) + 1 }));
      setSheetExpand((n) => n + 1);
    };
    const status = h
      ? {
          color: highlightColor(h.status, h.score),
          text: `${h.tests
            .slice(0, 3)
            .map((t) => `${highlightName(t)} ${t.status === 'high' ? '▲' : t.status === 'low' ? '▼' : ''}`)
            .join(', ')} · ${SCORE_WORD[Math.min(3, Math.round(h.score))]} sapma`,
        }
      : findings.length
        ? { color: '#5eead4', text: `${findings.length} ilişkili sonucun aralıkta` }
        : { color: '#667085', text: 'Sonuçlarınla ilişkisi yok' };
    if (cloudPart) {
      return {
        caps: `Bölüm · ${s.nameTr}`,
        title: cloudPart.label,
        latin: cloudPart.latin ?? partLatin(cloud.structure, cloudPart.raw),
        note: cloudPart.def?.info,
        actions: [
          ...(enterInterior ? [enterInterior] : []),
          ...(scene ? [{ key: 'temel', label: 'Daha derine in', sub: INSIDE[scene].title, onClick: () => enter(scene, cloud.structure, 'temel') }] : []),
          { key: 'detay', label: 'Ayrıntılar', sub: 'bölüm paneli', onClick: () => openPanel('anatomy') },
        ],
        more: { label: `← ${s.nameTr}`, onClick: () => { setPartKey(null); setCloud(null); } },
      };
    }
    return {
      caps: systemById.get(s.systems[0]!)?.nameTr ?? 'Yapı',
      title: s.nameTr.replace(/ \(şematik\)$/i, ''),
      latin: s.latin,
      status,
      note: h ? undefined : s.blurb,
      actions: [
        { key: 'mine', label: 'Sonucum', sub: abnormal.length ? `${abnormal.length} aralık dışı` : findings.length ? `${findings.length} sonuç` : 'sonuç yok', primary: !!h, disabled: !findings.length, onClick: () => openPanel('mine') },
        // Bu bölgenin görüntülemesi (MR, BT, röntgen…) varsa en yenisine tek dokunuşla gidilir.
        ...imaging.slice(0, 1).map((st) => ({
          key: 'goruntuleme',
          label: imaging.length > 1 ? `Görüntülemem (${imaging.length})` : 'Görüntülemem',
          sub: `${CATEGORY_SHORT[st.category]} · ${formatDate(st.date)}`,
          onClick: () => go({ name: 'document', id: st.head.id }),
        })),
        // İçine gir = organın kendi iç dünyası (lümen / parankim / odacık…). Doku ve hücre sahnesi "Daha derine in"dir.
        ...(enterInterior ? [{ ...enterInterior, primary: !h }] : []),
        ...(scene
          ? [
              { key: 'benim', label: 'Sonucuma göre', sub: findings.length ? 'senin değerlerinle' : 'ilişkili sonuç yok', disabled: !findings.length, onClick: () => enter(scene, cloud.structure, 'benim') },
              { key: 'derin', label: 'Daha derine in', sub: `doku · ${INSIDE[scene].title}`, onClick: () => enter(scene, cloud.structure, 'temel') },
            ]
          : []),
      ],
      more: { label: 'Tüm ayrıntılar', onClick: () => openPanel('anatomy') },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloud, vessels, highlights, interp, studies]);

  if (!webgl) {
    return (
      <div className="mx-auto max-w-lg p-6">
        <Banner tone="warn">
          Bu cihazda 3D grafik (WebGL) kullanılamıyor. Sonuçlarını ve açıklamaları Sonuçlar ekranında görebilirsin.
        </Banner>
      </div>
    );
  }

  const light = theme === 'light';
  const real = look.look === 'real';
  // Vücut seviyesinin arayüzü (sistem menüsü, araçlar, bilgi paneli) yalnızca vücut sahnesinde; iç dünyada seviye paneli.
  const bodyUi = shownKey === 'body' && route.name !== 'interior';
  const navLevel = lv ? lv.level : structure ? 'organ' : system ? 'system' : 'body';
  // Etiketler: iç dünya, doku/hücre ve simülasyon sahnelerinde ad + cümle; vücutta organ ve sistem görünümünde yalnız ad.
  const labelScope = shownKey !== 'body' || section || (route.name === 'body' && (!!structure || !!system));
  const labelsOn = labelScope && !busy && !immersive && !intro && !cloud && !scenePending && vp.width > 0 && sceneKey === shownKey && (shownKey !== 'body' || !structure || boxes.has(structure));
  const labelEpoch = `${canvasKey}|${shownKey}|${lv?.def.organId ?? ''}|${lv?.idx ?? ''}|${lvStage}|${insideState?.stage ?? ''}|${structure ?? ''}|${system ?? ''}|${section}|${body}|${partKey ?? ''}|${focusReady}|${models.done}|${[...hidden].join()}|${isolate}|${innerView}|${clip.on ? clip.axis + clip.at.toFixed(2) : ''}|${detached}`;
  const compactLabels = shownKey === 'body' && !section;
  const onPhase = (p: Phase) => {
    // Yavaş karede React ardışık evreleri birleştirir; kök öznitelik her evreyi hemen bildirir.
    if (rootRef.current) rootRef.current.dataset.transition = p;
    setPhase(p);
  };

  return (
    <div
      ref={rootRef}
      className="explore-bg relative h-full w-full select-none overflow-hidden"
      style={{ ['--kh-accent' as string]: accent }}
      data-testid="explorer"
      data-level={navLevel}
      data-scene={shownKey}
      data-target-scene={sceneKey}
      data-section={section ? interiorStructure : undefined}
      data-section-cut={sectionCut ? 'true' : undefined}
      data-transition={phase}
      {...(lv
        ? {
            'data-interior': lv.def.organId,
            'data-stage': lv.stage.id,
            'data-stage-index': lv.idx + 1,
            'data-current-level': lv.stage.scale,
            'data-current-node': lv.stage.kind,
            'data-stage-count': lv.def.stages.length,
            'data-type': lv.def.type,
            'data-archetype': interiorArchetype(lv.def),
            'data-scene-kind': lv.micro ?? (lv.scene.kind === 'interior' ? lv.def.interiorScene.kind : lv.scene.kind === 'wall' ? 'wall' : `inside:${lv.scene.id}`),
            'data-focus': lv.scene.kind === 'interior' ? lv.scene.focus : lv.scene.kind,
          }
        : {})}
    >
      <Canvas
        key={canvasKey}
        className="!absolute inset-0 touch-none"
        frameloop="demand"
        dpr={sceneDpr()}
        events={sceneEvents}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        camera={{ fov: 35, near: 0.01, far: 40, position: [...(intro ? INTRO_START.position : OVERVIEW.position)] }}
        onCreated={({ gl, camera }) => {
          cameraRef.current = camera as PerspectiveCamera;
          gl.localClippingEnabled = true;
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setContextLost(true);
          });
          gl.domElement.setAttribute('aria-label', '3D anatomi sahnesi. Yapıları yandaki panelden ya da aramadan da seçebilirsin.');
          gl.domElement.setAttribute('role', 'img');
        }}
        onPointerMissed={() => {
          onHover(null);
          setCloud(null);
        }}
      >
        <SceneThemeContext value={theme}>
          <SimScrubContext value={scrub}>
          <SceneDirector
            target={sceneKey}
            color={accent}
            origin={origin}
            center={center}
            dir={dir}
            theme={theme}
            onProgress={onProgress}
            ready={!scenePending}
            reducedMotion={reducedMotion}
            delay={transitionDelay}
            onPhase={onPhase}
            onSwap={(key) => {
              setShownKey(key);
              // Yeni seviyenin kamera hareketleri normal hızda (dalışta hızlandırılmıştı)
              const c = controlsRef.current;
              if (c) c.smoothTime = reducedMotion ? 0.2 : 0.55;
            }}
          >
            {(shown) => (
              <>
                <MotionDpr />
                <BodyScene
                  parts={models.parts}
                  schematic={models.schematic}
                  visible={shown === 'body'}
                  isVisible={isVisible}
                  highlights={highlights}
                  focus={focus}
                  focusParts={focusParts}
                  away={awayParts}
                  skinMode={section ? 'hidden' : layers.skin}
                  section={section}
                  accent={accent}
                  reducedMotion={reducedMotion}
                  onPick={onPick}
                  onHover={onHover}
                  hidden={hidden}
                  isolate={(isolate && !!structure) || section}
                  innerView={innerView && !section}
                  clip={shown === 'body' ? clipPlane : null}
                  theme={theme}
                  partLevel={structure ?? null}
                  detach={detach}
                  muted={muted}
                />
                {shown === 'body' && routes.length > 0 && <FlowRoutes routes={routes} still={reducedMotion} />}
                {shown !== 'body' && SceneComp && insideState && (
                  <Suspense fallback={<ScenePending onChange={setScenePending} />}>
                    <SceneComp key={shownInside} state={insideState} onSelect={insideActions.select} reducedMotion={reducedMotion} params={sceneParams} origin={fromStructure} theme={theme} />
                  </Suspense>
                )}
                {shown.startsWith('ic:') && shownLv && shownLv.scene.kind !== 'inside' && (
                  <InteriorWorld
                    key={shown}
                    spec={shownLv.def.interiorScene}
                    micro={shownLv.micro}
                    pancreaticStage={shownLv.def.organId === 'pancreas' ? shownLv.stage.id : undefined}
                    focus={shownLv.scene.kind === 'interior' ? shownLv.scene.focus : 'wall'}
                    progress={shownLv.scene.kind === 'interior' ? shownLv.scene.progress : 1}
                    wall={shownLv.scene.kind === 'wall'}
                    layers={shownLv.def.wallLayers}
                    unitLayers={UNIT_LAYERS[shownLv.def.organId]}
                    highlightLayer={shownLv.scene.kind === 'wall' ? shownLv.scene.highlight : undefined}
                    glowLayer={worldPick?.startsWith('layer:') ? worldPick.slice(6) : undefined}
                    stations={shownLv.def.routes?.[0]?.steps.length}
                    playing
                    reducedMotion={reducedMotion}
                    entry={entry}
                    leaving={leaving}
                    view={worldView}
                    onSubject={onSubject}
                  />
                )}
                {shown.startsWith('in:') && LvComp && lvState && (
                  <Suspense fallback={<ScenePending onChange={setScenePending} />}>
                    <StageDepthContext.Provider value={lvScene?.depth ?? 0}>
                    <LvComp key={shown} state={lvState} onSelect={setPicked} reducedMotion={reducedMotion} params={lvParams} origin={structure} theme={theme} depth={lvScene?.depth ?? 0} />
                    </StageDepthContext.Provider>
                  </Suspense>
                )}
              </>
            )}
          </SceneDirector>
          </SimScrubContext>
          <LabelAnchors
            bus={bus}
            enabled={labelsOn}
            epoch={labelEpoch}
            area={{ left: 0, top: labelTop / Math.max(1, vp.height), right: 1 - cover.right / Math.max(1, vp.width), bottom: 1 - cover.bottom / Math.max(1, vp.height) }}
            translate={translateKey}
          />
          <CloudAnchor point={cloud && bodyUi ? cloud.point : null} refs={cloudRefs} cover={coverRef} />
          {sectionClip && slidingPlane && <PlaneSlide plane={slidingPlane} to={sectionClip} instant={reducedMotion} />}
          <CameraProbe rootRef={rootRef} subjectRef={subjectRef} />
        </SceneThemeContext>
        {/* Gerçekçi görünümde vücut sahnesinin kendi sinematik ışıkları da var (BodyScene); genel ışık azalır */}
        <ambientLight intensity={real ? (light ? 0.22 : 0.08) : light ? 0.5 : 0.22} />
        <directionalLight position={[1.2, 2, 2.5]} intensity={real ? (light ? 0.7 : 0.45) : light ? 1.25 : 1.05} />
        <directionalLight position={[-1.5, 0.5, -2]} intensity={real ? 0.15 : light ? 0.55 : 0.35} />
        <Env intensity={real ? (light ? 0.55 : 0.35) : light ? 0.95 : 0.75} />
        <CameraControls ref={setControls} makeDefault minDistance={0.05} maxDistance={6} smoothTime={0.55} draggingSmoothTime={0.1} dollySpeed={0.6} />
      </Canvas>

      {/* Yalnızca model kipinden çıkış: küçük, köşede */}
      {immersive && (
        <button
          type="button"
          onClick={() => setImmersive(false)}
          className="absolute right-3 top-3 z-40 flex items-center gap-1.5 rounded-full border border-ink-600/60 bg-ink-950/55 px-2.5 py-1.5 text-fg-muted backdrop-blur transition hover:text-fg"
          aria-label="Arayüzü göster"
          title="Arayüzü göster (Esc)"
        >
          <MinimizeIcon size={15} />
          <Caps className="text-[10px]">Arayüz</Caps>
        </button>
      )}

      {/* Üst çubuk: geri + gezinme yolu + vücut seçimi + katmanlar; iç dünyada altında ölçek rayı */}
      {!immersive && (
      <div ref={headRef} className={`pointer-events-none absolute inset-x-0 top-0 z-20 ${lv ? (shownKey === 'body' ? 'bg-gradient-to-b from-ink-950/85 via-ink-950/60 to-transparent' : 'bg-gradient-to-b from-ink-950 via-ink-950/85 to-transparent pb-3') : ''}`} style={lv || railView ? { paddingRight: cover.right } : undefined}>
      <div className="flex items-start gap-2 px-4 pt-4 md:gap-3 md:px-6 md:pt-5">
        {lv && backAction && (
          <button
            type="button"
            data-testid="level-action"
            data-action="back"
            onClick={() => backAction.to && go(routeOf(lv.def, backAction.to))}
            aria-label={`Geri: ${backAction.sub ?? ''}`}
            title={`Geri: ${backAction.sub ?? ''}`}
            className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink-600/70 bg-ink-950/70 text-fg backdrop-blur transition hover:border-ink-500"
          >
            <ChevronLeftIcon size={18} />
            <span className="sr-only">Geri</span>
          </button>
        )}
        {/* Telefonda iç dünyada yalnız organın adı; dokununca bütün yol açılır. */}
        {lv && phone && !pathOpen ? (
          <button type="button" onClick={() => setPathOpen(true)} aria-expanded={false} aria-label={`${lv.def.name}: gezinme yolunu göster`} className="pointer-events-auto min-h-11 min-w-0 flex-1 truncate text-center text-[16px] font-semibold text-fg" data-testid="level-name">
            {lv.level === 'interior' || lv.level === 'region' ? lv.def.name : shortTitle(lv.stage)}
          </button>
        ) : bodyUi && phone ? (
          <>
            {(structure || system || focusTest) && (
              <button type="button" onClick={goUp} aria-label="Geri" className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink-600/70 bg-ink-950/70 text-fg backdrop-blur">
                <ChevronLeftIcon size={18} />
              </button>
            )}
            <nav aria-label="Keşif seviyesi" className="min-w-0 flex-1 self-center">
              <span className="block truncate text-[17px] font-semibold text-fg" aria-current="location">
                {structure || system || focusTest ? crumbs[crumbs.length - 1]!.label : '3B vücut'}
              </span>
            </nav>
            <button type="button" onClick={() => setSearchOpen(true)} aria-label="Ara" className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink-600/70 bg-ink-950/70 text-fg backdrop-blur">
              <SearchIcon size={18} />
            </button>
            <button type="button" onClick={() => setViewOpen(true)} aria-haspopup="dialog" className="pointer-events-auto flex h-11 shrink-0 items-center gap-2 rounded-full border border-ink-600/70 bg-ink-950/70 px-4 text-[14px] text-fg backdrop-blur" data-testid="view-open">
              <LayersIcon size={16} /> Görünüm
            </button>
          </>
        ) : (
        <div className="min-w-0 flex-1 self-center">
          {/* Masaüstünde sağ panelin üstüne taşmasın: uzun yol görünür tuval alanında sarılır. */}
          <div className="md:max-w-[34rem]">
            <Breadcrumb items={crumbs} accent={accent} />
            {/* Telefonda etiket gezinme yolunun altında akar (uzun yol sarınca üst üste binmesin). */}
            {shownInside && (
              <div className="mt-2 md:hidden">
                <SimulationBadge scene={shownInside} />
              </div>
            )}
          </div>
        </div>
        )}
        {bodyUi && !phone && (
          <>
            <div className="pointer-events-auto flex rounded-full border border-ink-600/70 bg-ink-950/70 p-0.5 backdrop-blur" role="radiogroup" aria-label="Vücut modeli">
              {(
                [
                  ['male', 'Erkek'],
                  ['female', 'Kadın'],
                ] as const
              ).map(([b, label]) => (
                <button
                  key={b}
                  type="button"
                  role="radio"
                  aria-checked={body === b}
                  onClick={() => switchBody(b)}
                  className={`rounded-full px-2.5 py-1 transition md:px-3 ${body === b ? 'bg-ink-700 text-fg' : 'text-fg-muted hover:text-fg'}`}
                >
                  <Caps>{label}</Caps>
                </button>
              ))}
            </div>
            <div className="pointer-events-auto relative">
              <button
                type="button"
                className="flex items-center gap-2 rounded-full border border-ink-600/70 bg-ink-950/70 px-3 py-1.5 text-fg-muted backdrop-blur transition hover:text-fg"
                onClick={() => setLayersOpen((v) => !v)}
                aria-expanded={layersOpen}
                aria-label="Katmanlar"
              >
                <LayersIcon size={15} />
                <span className="hidden md:inline">
                  <Caps>Katmanlar</Caps>
                </span>
              </button>
              {layersOpen && (
                <div className="absolute right-0 top-11">
                  <LayersMenu
                    layers={layers}
                    onChange={setLayers}
                    onClose={() => setLayersOpen(false)}
                    packs={{ active: models.packs.filter((p) => p.status === 'ready').length, onOpen: () => go({ name: 'privacy' }) }}
                  />
                </div>
              )}
            </div>
          </>
        )}
        {shownInside && (
          <div className="hidden md:block">
            <SimulationBadge scene={shownInside} />
          </div>
        )}
        {!(bodyUi && phone) && <button
          type="button"
          onClick={() => {
            setLayersOpen(false);
            setImmersive(true);
          }}
          className={`pointer-events-auto flex shrink-0 items-center justify-center rounded-full border border-ink-600/70 bg-ink-950/70 text-fg-muted backdrop-blur transition hover:text-fg ${lv ? 'h-11 w-11' : 'px-3 py-1.5'}`}
          aria-label="Yalnızca modeli göster"
          title="Yalnızca modeli göster: panelleri gizle (F)"
        >
          <MaximizeIcon size={15} />
        </button>}
      </div>
      {railView && nodes.length > 0 && (
        <div className="flex justify-center px-4 pt-1.5 md:pt-2">
          <ScaleRail nodes={nodes} at={railAt} markerRef={markerRef} fillRef={fillRef} disabled={busy} onSelect={(n: RailNode) => n.to && go(routeOf(railView.def, n.to))} />
        </div>
      )}
      </div>
      )}

      {/* Modelin üstünde: etiketler, kişinin sonucu, dalış anlatımı */}
      <LabelOverlay
        bus={bus}
        epoch={labelEpoch}
        text={labelText}
        onSelect={onLabel}
        onOpen={shownKey === 'body' && !section ? openLabel : undefined}
        selected={labelSelected}
        weight={labelWeight}
        viewport={vp}
        cover={cover}
        top={labelTop + (cardH ? cardH + 6 : 0)}
        left={compactLabels ? (phone ? 48 : system && !structure ? 200 : 40) : 0}
        max={phone ? 9 : 14}
        visible={labelsOn}
        pin={showCard && cardH ? { x: (vp.width - cover.right) / 2, y: labelTop + cardH } : null}
      />
      {lv && !busy && !immersive && cardLabs.length > 0 && (
        <div className="pointer-events-none absolute left-0 z-20 flex justify-center" style={{ top: labelTop, right: cover.right }}>
          <div ref={cardRef}>
          {showCard ? (
            <div className="kh-fade-in">
              <ResultCard labs={cardLabs} index={Math.min(cardIdx, cardLabs.length - 1)} onIndex={setCardIdx} onOpen={(l) => go({ name: 'result', key: l.testKey })} onClose={() => setCardOpen(false)} />
            </div>
          ) : (
            <button type="button" data-testid="result-chip" onClick={() => setCardOpen(true)} className="pointer-events-auto flex min-h-[44px] max-w-[16rem] items-center gap-2 rounded-full border border-ink-600 bg-ink-950/80 px-4 text-[13px] text-fg">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--kh-accent)]" aria-hidden="true" />
              <span className="truncate">Sonucun · {cardLabs[0]!.name}{cardLabs.length > 1 ? ` +${cardLabs.length - 1}` : ''}</span>
            </button>
          )}
          </div>
        </div>
      )}
      {diving && (lv || inside || railView || shownKey !== 'body') && <DiveOverlay dir={dir} title={diveTitle} text={diveText} counterRef={zoomRef} touch={phone} />}


      {/* Araç çubuğu ve kesit */}
      {bodyUi && !intro && !immersive && (
        <div className={`pointer-events-none absolute left-4 z-20 flex flex-col items-start gap-2 md:left-6 top-[4.75rem] md:top-auto md:bottom-20`}>
          {!phone && <ToolBar
            canFocusTools={!!structure}
            hasInner={hasInner}
            isolate={isolate && !!structure}
            inner={innerView}
            clip={clip.on}
            hiddenCount={hidden.size}
            detached={detached && !!structure}
            onDetach={() => setDetached((v) => !v)}
            onSearch={() => setSearchOpen(true)}
            onIsolate={() => setIsolate((v) => !v)}
            onHide={hideCurrent}
            onRestore={() => setHidden(new Set())}
            onClip={() => setClip((c) => ({ ...c, on: !c.on }))}
            onInner={() => setInnerView((v) => !v)}
            onHelp={() => setHelpOpen(true)}
          />}
          {clip.on && <ClipPanel clip={clip} onChange={setClip} />}
          {phone && viewChanged && (
            <button type="button" onClick={resetTools} className="pointer-events-auto flex min-h-11 items-center gap-2 rounded-full border border-ink-600/70 bg-ink-950/80 px-4 text-[13px] text-fg backdrop-blur" data-testid="view-reset">
              <XIcon size={14} /> Normal görünüme dön
            </button>
          )}
          {!phone && highlights.size > 0 && !structure && !focusTest && (
            <button
              type="button"
              onClick={() => setResultFocus((v) => !v)}
              aria-pressed={resultFocus}
              className="pointer-events-auto flex items-center gap-2 rounded-full border border-ink-600/60 bg-ink-950/70 px-3 py-1.5 text-xs text-fg-muted backdrop-blur transition hover:text-fg"
            >
              <span className={`h-2 w-2 rounded-full ${resultFocus ? 'bg-[var(--kh-accent)] shadow-[0_0_8px_var(--kh-accent)]' : 'border border-ink-500'}`} />
              Sonucumla ilişkili organlar belirgin
            </button>
          )}
        </div>
      )}

      {/* Sistem menüsü */}
      {bodyUi && !phone && !structure && !focusTest && !immersive && (
        <nav
          aria-label="Vücut sistemleri"
          className="pointer-events-auto absolute inset-x-0 top-12 z-10 flex gap-1.5 overflow-x-auto px-4 pb-2 md:inset-x-auto md:left-6 md:top-24 md:w-48 md:flex-col md:gap-0 md:overflow-visible md:px-0"
        >
          <span className="hidden pb-2 md:block">
            <Caps className="text-fg-faint">Sistemler</Caps>
          </span>
          {MENU_SYSTEMS.map((id) => {
            const s = systemById.get(id)!;
            const active = system === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => go(active ? { name: 'body' } : { name: 'body', system: id })}
                aria-pressed={active}
                className={`flex shrink-0 items-center gap-2.5 rounded-full border px-3 py-1.5 text-left text-xs transition md:rounded-none md:border-0 md:border-l md:py-2 md:pl-3 md:text-[13px] ${
                  active ? 'bg-white/[0.04] text-fg' : 'border-ink-600/70 bg-ink-950/60 text-fg-muted hover:text-fg md:bg-transparent'
                }`}
                style={{ borderColor: active ? s.color : undefined }}
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: s.color }} />
                {s.nameTr}
              </button>
            );
          })}
        </nav>
      )}

      {/* Kamera denetimleri */}
      {(bodyUi || shownInside) && (
        <div className="pointer-events-none absolute bottom-[40%] left-4 z-10 hidden md:bottom-6 md:left-6 md:block">
          <ViewControls onView={onView} onZoom={onZoom} onReset={onReset} />
        </div>
      )}

      {/* Bağlam paneli */}
      {!intro && bodyUi && !immersive && (
        <ContextSheet
          onSize={onCover}
          label="Bilgi paneli"
          onClose={structure || system || focusTest ? goUp : undefined}
          peek={!!cloudData}
          expandNonce={sheetExpand}
          summary={
            structure
              ? (part?.label ?? structureById.get(structure)!.nameTr)
              : system
                ? systemById.get(system)!.nameTr
                : focusTest
                  ? `Tahlil · ${testByKey.get(focusTest)!.nameTr}`
                  : 'Vücut ve sonuçların'
          }
        >
          <div key={`${structure}-${system}-${focusTest}-${partKey}-${panelTab?.n ?? 0}`} className="kh-fade-in">
            {structure ? (
              <OrganPanel
                structure={structure}
                body={body}
                onSwitchBody={switchBody}
                schematicLeft={models.schematic.some((p) => p.structure === structure)}
                highlights={highlights}
                series={seriesMap}
                vessels={vessels}
                selectedPart={partKey}
                onSelectPart={setPartKey}
                onEnter={(scene, m) => enter(scene, structure, m)}
                onEnterScene={(scene, from) => enter(scene, from)}
                interp={interp}
                initialTab={panelTab?.tab}
                imaging={studies ? studiesForStructure(structure, studies) : []}
              />
            ) : system ? (
              <SystemPanel system={system} body={body} highlights={highlights} series={seriesMap} interp={interp} onEnter={(scene, from) => enter(scene, from)} />
            ) : focusTest ? (
              <TestPanel testKey={focusTest} series={seriesMap} interp={interp} onEnter={(scene, from) => enter(scene, from)} />
            ) : (
              <BodyIntroPanel highlights={highlights} series={seriesMap} hasReports={!!reports?.length} interp={interp} onEnter={(scene, from) => enter(scene, from)} />
            )}
          </div>
        </ContextSheet>
      )}
      {shownInside && insideState && !immersive && (
        <ContextSheet onSize={onCover} label="Simülasyon paneli" onClose={goUp} summary={INSIDE[shownInside].title} startOpen>
          {ready ? (
            personal && <InsidePanel state={insideState} actions={insideActions} personal={personal} origin={fromStructure} />
          ) : (
            <p className="text-sm text-fg-muted">Bu sahne henüz hazır değil (HAZIR DEĞİL).</p>
          )}
        </ContextSheet>
      )}

      {lv && !immersive && (
        <LevelDock
          view={lv}
          actions={lvActions.filter((a) => a.id !== 'back')}
          onAction={(a: LevelAction) => a.to && go(routeOf(lv.def, a.to))}
          accent={accent}
          onSize={onCover}
          view2={canSection ? { schematic: schematicInside, onToggle: () => setSchematicOf(schematicInside ? null : lv.def.organId) } : null}
          personal={lvPersonal}
          label={lvLabel}
          busy={busy}
          diving={diving}
          picked={pickedInfo}
          onUnpick={unpick}
          headline={live ? { title: live.title, text: live.text } : null}
          hint={timeline ? null : sectionCut && tapRoutes ? 'Bir noktaya dokun: adı açılsın, akış o yoldan geçsin.' : 'Bir noktaya dokun: adı ve görevi açılsın.'}
          timeline={
            timeline && !busy && shownKey === sceneKey ? (
              <TimelineBar
                key={`${lv.def.organId}:${lv.idx}`}
                tl={timeline}
                scene={lvScene!.id}
                start={timeline.kind === 'beat' ? 0 : (lvScene!.stage + 0.02) / timeline.segments.length}
                scrub={scrub}
                autoplay={!reducedMotion}
                onSegment={onSegment}
                onPlaying={setTlPlaying}
              />
            ) : null
          }
          note={
            section && !sectionCut ? (
              <div className="mt-2 rounded-xl border border-ink-600/70 p-3 text-[12.5px] text-fg-muted" data-testid="section-note">
                Bu yapının temel modeli şematik bir çizimdir; kesiti gerçek anatomiyi göstermez. Gerçek iç yapısı (kıkırdaklar, kemikçikler, bez lobları) <strong className="text-fg">Baş-boyun</strong> anatomi paketindedir; paket kapalı ya da henüz yükleniyor.
                <button type="button" className="mt-1 block min-h-8 text-accent underline" onClick={() => go({ name: 'privacy' })}>
                  Anatomi paketleri →
                </button>
              </div>
            ) : null
          }
          personal3D={lvPersonal3D}
        />
      )}

      {cloudData && bodyUi && <OrganCloud data={cloudData} refs={cloudRefs} accent={accent} onClose={() => setCloud(null)} />}

      <Tooltip ref={tooltipRef} />

      {scenePending && !diving && (shownInside || shownKey.startsWith('in:')) && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 z-20 flex justify-center md:right-[26rem]" role="status" aria-live="polite">
          <div className="flex items-center gap-2 rounded-full border border-ink-600/70 bg-ink-950/80 px-4 py-2 backdrop-blur">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" aria-hidden="true" />
            <Caps className="text-fg-muted">{shownInside ? INSIDE[shownInside].title : lvScene ? INSIDE[lvScene.id].title : 'Sahne'} hazırlanıyor…</Caps>
          </div>
        </div>
      )}
      {!models.done && shownKey === 'body' && <LoadingLine progress={models.progress} label={`${body === 'female' ? 'Kadın' : 'Erkek'} anatomi modelleri yükleniyor`} />}
      {models.failed.length > 0 && (
        <div className="absolute bottom-4 left-4 z-30 max-w-sm">
          <Banner tone="error">Bazı modeller yüklenemedi: {models.failed.join(', ')}.</Banner>
        </div>
      )}

      {searchOpen && <SearchOverlay onClose={() => setSearchOpen(false)} onBody={switchBody} extra={elementSearch} />}
      {bodyUi && phone && (
        <ViewSheet
          open={viewOpen}
          onClose={() => setViewOpen(false)}
          body={body}
          onBody={switchBody}
          system={system ?? null}
          onSystem={(id) => go(id ? { name: 'body', system: id } : { name: 'body' })}
          organ={structure ? structureById.get(structure)!.nameTr : null}
          tools={{
            isolate: isolate && !!structure,
            onIsolate: () => setIsolate((v) => !v),
            detached: detached && !!structure,
            onDetach: () => setDetached((v) => !v),
            onHide: hideCurrent,
            inner: hasInner ? innerView : null,
            onInner: () => setInnerView((v) => !v),
            hidden: hidden.size,
            onRestore: () => setHidden(new Set()),
          }}
          clip={clip.on}
          onClip={() => setClip((c) => ({ ...c, on: !c.on }))}
          related={highlights.size > 0 && !structure && !focusTest ? { on: resultFocus, toggle: () => setResultFocus((v) => !v) } : null}
          onModelOnly={() => setImmersive(true)}
          layers={layers}
          onLayers={setLayers}
          packs={{ active: models.packs.filter((p) => p.status === 'ready').length, onOpen: () => go({ name: 'privacy' }) }}
        />
      )}
      {helpOpen && <HelpOverlay onClose={() => setHelpOpen(false)} />}

      {/* Açılış */}
      {intro && (
        <button
          type="button"
          className="kh-fade-in absolute inset-0 z-40 flex flex-col items-center justify-end bg-gradient-to-b from-transparent via-transparent to-ink-950/80 pb-16 text-center"
          onClick={endIntro}
          aria-label="Açılışı atla"
        >
          <Caps className="text-fg-faint">Kan Haritası · Keşfet</Caps>
          <span className="mt-3 text-4xl font-extralight tracking-[-0.03em] text-fg md:text-6xl">İnsan vücudu</span>
          <span className="mt-4 text-sm text-fg-muted">
            {bodyLoaded ? 'Dokun ya da sürükle' : 'Model hazırlanıyor…'} · <span className="underline underline-offset-4">Atla</span>
          </span>
        </button>
      )}

      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-ink-950/90 p-6">
          <div className="max-w-sm text-center">
            <p className="text-sm text-fg-muted">Grafik bağlamı kayboldu (cihaz belleği ya da arka plana alma).</p>
            <button
              type="button"
              className="btn-primary mt-4"
              onClick={() => {
                setContextLost(false);
                setCanvasKey((k) => k + 1);
              }}
            >
              Sahneyi yeniden başlat
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Oda ışığı ortamı (ağ isteği yok; sahne içinde üretilir). */
/** Kesit düzlemini hedefine yumuşakça kaydırır (malzemeler aynı düzlem nesnesini kullanır). */
function PlaneSlide({ plane, to, instant }: { plane: Plane; to: Plane; instant: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [to, invalidate]);
  useFrame((_, dt) => {
    const d = to.constant - plane.constant;
    if (d === 0) return;
    plane.constant = instant || Math.abs(d) < 1e-5 ? to.constant : plane.constant + d * (1 - Math.exp(-Math.min(dt, 0.1) * 6));
    invalidate();
  });
  return null;
}

/**
 * Kamera ve kadraj durumunu kök öğeye yazar (uçtan uca testler gerçek kamera hareketini ve ekrana sığmayı
 * denetler): data-camera = konum|hedef|görüş açısı; data-camera-moving; data-subject = kadrajdaki nesnenin
 * ekrandaki dairesi (merkez x, y ve yarıçap, CSS pikseli).
 */
function CameraProbe({ rootRef, subjectRef }: { rootRef: RefObject<HTMLDivElement | null>; subjectRef: RefObject<{ center: [number, number, number]; radius: number } | null> }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const controls = useThree((s) => s.controls) as unknown as CameraControlsImpl | null;
  const size = useThree((s) => s.size);
  const last = useRef('');
  const tmp = useMemo(() => ({ t: new Vector3(), c: new Vector3(), d: new Vector3() }), []);
  // Hareket durumu kare hızından bağımsız: kamera denetiminin olaylarından (geçiş başladı / güncellendi → uyudu).
  useEffect(() => {
    if (!controls || typeof controls.addEventListener !== 'function') return;
    const set = (v: string) => () => {
      if (rootRef.current) rootRef.current.dataset.cameraMoving = v;
    };
    const on = set('true');
    const off = set('false');
    controls.addEventListener('transitionstart', on);
    controls.addEventListener('controlstart', on);
    controls.addEventListener('update', on);
    controls.addEventListener('sleep', off);
    if (rootRef.current && !rootRef.current.dataset.cameraMoving) rootRef.current.dataset.cameraMoving = controls.active ? 'true' : 'false';
    return () => {
      controls.removeEventListener('transitionstart', on);
      controls.removeEventListener('controlstart', on);
      controls.removeEventListener('update', on);
      controls.removeEventListener('sleep', off);
    };
  }, [controls, rootRef]);
  useFrame(() => {
    const el = rootRef.current;
    if (!el) return;
    const p = camera.position;
    const t = controls && typeof controls.getTarget === 'function' ? controls.getTarget(tmp.t) : tmp.t.set(0, 0, 0);
    const f = (v: Vector3) => `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    const cam = `${f(p)}|${f(t)}|${camera.fov.toFixed(0)}`;
    if (cam !== last.current) {
      last.current = cam;
      el.dataset.camera = cam;
    }
    const sub = subjectRef.current;
    if (!sub) {
      delete el.dataset.subject;
      return;
    }
    tmp.c.set(...sub.center);
    const dist = tmp.d.copy(tmp.c).sub(p).length();
    tmp.c.project(camera);
    const cx = ((tmp.c.x + 1) / 2) * size.width;
    const cy = ((1 - tmp.c.y) / 2) * size.height;
    const r = (sub.radius / (Math.max(dist, 1e-3) * Math.tan(MathUtils.degToRad(camera.fov) / 2))) * (size.height / 2);
    el.dataset.subject = `${cx.toFixed(1)},${cy.toFixed(1)},${r.toFixed(1)}`;
  });
  return null;
}
