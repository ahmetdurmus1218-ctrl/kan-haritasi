import { Box3, CatmullRomCurve3, DoubleSide, Group, Mesh, MeshStandardMaterial, Plane, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import type { LoadableAsset, ModelPart } from '../anatomy/models';
import type { BodyModel } from '../anatomy/assets.generated';

/**
 * "Normal işleyiş": her organ kendi GERÇEK referans modeliyle (HRA, BodyParts3D, Z-Anatomy) gösterilir; akış yolları
 * ve hareketler onun üstüne eklenir. Kesit payı organa göredir: içi görülmesi gereken organda ön yüz kesilir, ince
 * ya da kıvrımlı organda (pankreas, bağırsaklar) hiçbir şey kesilmez, yüzey saydamlaşır.
 */
export const mechanisms = {
  lungs: ['Havanın yolu', 'Soluk alırken diyafram aşağı iner, akciğerler genişler. Hava soluk borusundan bronşlara dağılır. Soluk verirken akış tersine döner.'],
  airways: ['Bronşlara dağılım', 'Kıkırdak halkalar soluk borusunun açık kalmasına yardım eder. Hava ana bronşlardan daha ince dallara geçer.'],
  kidneys: ['İdrarın toplanması', 'Böbreğin dış kabuğunda başlayan süzülme ve tüplerdeki işlemlerden sonra idrar, piramit uçlarından küçük çanaklara ve havuzcuğa ulaşır.'],
  liver: ['Karaciğere kan gelişi', 'Bağırsaktan gelen kan kapı toplardamarıyla karaciğere girer ve daha ince dallara ayrılır. Dallar, akış yönünü göstermek için çizildi.'],
  pancreas: ['Sindirim salgısının yolu', 'Enzim içeren sıvı küçük kanallardan ana kanala katılır ve onikiparmak bağırsağına akar. Hormonlar bu kanalı kullanmaz, kana geçer.'],
  'large-intestine': ['İçeriğin ilerlemesi', 'Kas tabakası bölgesel olarak kasılıp gevşer. İtici dalgalar içeriği çıkan kolondan enine ve inen bölümlere taşır.'],
  esophagus: ['Yutma dalgası', 'Yemek borusundaki kaslar lokmanın arkasında sırayla kasılır. Lokma mideye doğru ilerler.'],
  'small-intestine': ['Üç bölüm boyunca ilerleme', 'İçerik onikiparmak bağırsağından jejunuma, oradan ileuma geçer. Aydınlanan bölüm sırayı gösterir; bölgesel kasılmalar içeriği karıştırır.'],
  spleen: ['Kanın süzülmesi', 'Dalak atardamarı kanı iç kenardan getirir. Kan dalağın içinde yavaşlar, eskimiş alyuvarlar ayıklanır; süzülen kan dalak toplardamarıyla karaciğere doğru gider.'],
  thyroid: ['Hormonların kana geçişi', 'Tiroid, soluk borusunun önünde yer alır. Bezde hazırlanan hormonlar toplardamarlara geçer ve kanla vücuda dağılır.'],
  ear: ['Sesin iç kulağa taşınması', 'Ses kulak zarını titreştirir. Çekiç, örs ve üzengi bu titreşimi iç kulağa taşır. Salyangoz biçimli iç kulak şematik çizilmiştir.'],
} as const;
export type Mechanism = keyof typeof mechanisms;
export type FlowOrgan = Mechanism | 'stomach' | 'gallbladder' | 'urinary-tract' | 'eyes' | 'brain' | 'ovaries';

type Pt = [number, number, number];
interface Look {
  color: string;
  /** Son saydamlık (varsayılan 1). */
  opacity?: number;
  /** Kesit düzlemi bu parçayı kessin mi. */
  cut?: boolean;
}
interface Path {
  points: Pt[];
  width: number;
  tint: string;
  /** Gidip gelen akış (soluk). */
  tidal?: boolean;
  count?: number;
  speed?: number;
  /** Kanal çizilmesin, yalnız akış (yol modelde zaten görünüyorsa). */
  bare?: boolean;
}
interface FlowSpec {
  assets: LoadableAsset[];
  /** Baş-boyun paketi gerekli. */
  pack?: true;
  look: (p: ModelPart, mid: Vector3) => Look | null;
  /** Kesilen ön pay (derinliğin oranı); 0: kesit yok. */
  cut: number;
  /** Bakış: modelin y ekseni çevresinde dönüşü (radyan). */
  yaw?: number;
  /** Kadrajı belirleyen yapılar (yoksa çizilen her şey). */
  frame?: (p: ModelPart) => boolean;
  /** Akış yolları: erkek referansının koordinatlarında; kadında organın kutusuna taşınır. */
  paths?: Path[];
  move?: (p: ModelPart) => ((mesh: Mesh, base: Base, t: number) => void) | null;
}
interface Base {
  scale: Vector3;
  position: Vector3;
}

/** Erkek referans modelinde organ kutuları [min, max]: yolların kadın modeline taşınması için. */
const REF: Record<string, [number, number, number, number, number, number]> = {
  stomach: [-0.019, 0.2927, -0.0283, 0.1295, 0.4254, 0.0938],
  esophagus: [-0.012, 0.4073, -0.0365, 0.0208, 0.6748, 0.0136],
  liver: [-0.1235, 0.2771, -0.0834, 0.0653, 0.4552, 0.1138],
  pancreas: [-0.0228, 0.2962, -0.0323, 0.0761, 0.3682, 0.0554],
  'large-intestine': [-0.1148, -0.039, -0.0958, 0.1416, 0.4119, 0.139],
  kidneys: [-0.0922, 0.2258, -0.0679, 0.1058, 0.3451, 0.0225],
  'urinary-tract': [-0.0656, 0.0101, -0.0431, 0.0797, 0.3223, 0.0317],
  brain: [-0.0672, 0.7519, -0.0729, 0.064, 0.9054, 0.0766],
  spleen: [0.0273, 0.3104, -0.0811, 0.135, 0.4265, 0.0025],
  lungs: [-0.1177, 0.3727, -0.0881, 0.135, 0.6235, 0.0972],
  thyroid: [-0.0274, 0.6525, 0.0014, 0.0232, 0.6874, 0.0464],
  ear: [-0.103, 0.749, -0.0224, 0.0909, 0.8189, 0.0336],
};

const AIR = '#80d6df';
const breath = (t: number) => (1 - Math.cos(t * 1.56)) * 0.5;
const DUCT = '#f0b485';
/** Sırayla ilerleyen kasılma: `i`. bölüme dalga gelince 1. */
const wave = (t: number, i: number, n: number, speed = 1.1) => Math.exp(-Math.pow(((t * speed) % (n + 1)) - i - 0.4, 2) * 4);

const SPECS: Record<FlowOrgan, FlowSpec> = {
  lungs: {
    assets: ['respiratory'],
    cut: 0.42,
    look: (p) =>
      p.structure === 'lungs' ? { color: '#ca817c', opacity: 0.42, cut: true } : p.structure === 'diaphragm' ? { color: '#90352f' } : p.structure === 'airways' ? { color: DUCT } : null,
    move: (p) =>
      p.structure === 'lungs'
        ? (m, b, t) => {
            const i = breath(t);
            m.scale.set(b.scale.x * (1 + 0.045 * i), b.scale.y * (1 + 0.11 * i), b.scale.z * (1 + 0.048 * i));
            m.position.y = b.position.y - 0.009 * i;
          }
        : p.structure === 'diaphragm'
          ? (m, b, t) => {
              m.position.y = b.position.y - 0.022 * breath(t);
              m.scale.y = b.scale.y * (1 - 0.28 * breath(t));
            }
          : null,
    paths: airPaths(),
  },
  airways: {
    assets: ['respiratory'],
    cut: 0,
    look: (p) => (p.structure === 'airways' ? { color: DUCT, opacity: 0.9 } : p.structure === 'lungs' ? { color: '#ca817c', opacity: 0.14 } : null),
    frame: (p) => p.structure === 'airways',
    paths: airPaths(),
  },
  kidneys: {
    assets: ['urinary'],
    cut: 0.5,
    look: (p, mid) =>
      mid.x < 0 || !(p.structure === 'kidneys' || ['calyces', 'renal-pelvis'].includes(p.label ?? ''))
        ? null
        : p.label === 'pyramid' || p.label === 'papilla'
          ? { color: '#cb7969' }
          : p.structure === 'urinary-tract'
            ? { color: DUCT }
            : { color: '#9b433e', opacity: 0.62, cut: true },
    paths: [-2, -1, 0, 1, 2].map((i) => ({
      points: [[0.082, 0.299 + i * 0.014, -0.018], [0.071, 0.298 + i * 0.009, -0.018], [0.059, 0.296, -0.012], [0.052, 0.278, -0.011]] as Pt[],
      width: 0.0011,
      tint: '#efc781',
    })),
  },
  liver: {
    assets: ['digestive'],
    cut: 0.3,
    look: (p) => (p.structure !== 'liver' ? null : p.label === 'porta' ? { color: '#824661' } : { color: '#863c39', opacity: 0.45, cut: true }),
    paths: [
      { points: [[-0.012, 0.318, 0.026], [-0.014, 0.342, 0.028], [-0.013, 0.36, 0.028]], width: 0.0045, tint: '#8bbacd' },
      // sağ lob: üst, orta, alt dal
      ...([[-0.062, 0.41, 0.01], [-0.082, 0.365, 0.0], [-0.075, 0.325, 0.02]] as Pt[]).map((end) => ({ points: [[-0.013, 0.36, 0.028], [-0.036, 0.364, 0.018], end] as Pt[], width: 0.0024, tint: '#8bbacd' })),
      // sol lob
      ...([[0.03, 0.405, 0.055], [0.022, 0.375, 0.07]] as Pt[]).map((end) => ({ points: [[-0.013, 0.36, 0.028], [0.001, 0.374, 0.04], end] as Pt[], width: 0.0024, tint: '#8bbacd' })),
    ],
  },
  pancreas: {
    assets: ['digestive'],
    cut: 0,
    look: (p) =>
      p.structure === 'pancreas' ? (p.label === 'ducts' ? { color: '#f7d28a' } : { color: '#db9469', opacity: 0.5 }) : p.structure === 'small-intestine' && p.label === 'duodenum' ? { color: '#c98a74', opacity: 0.32 } : null,
    paths: [
      { points: [[0.069, 0.355, -0.02], [0.055, 0.35, -0.008], [0.028, 0.345, 0.022], [0.006, 0.33, 0.04], [-0.006, 0.312, 0.034], [-0.018, 0.304, 0.036]], width: 0.0016, tint: '#ffe7a0', bare: true, count: 9 },
    ],
  },
  'large-intestine': {
    assets: ['digestive'],
    cut: 0,
    look: (p) => (p.structure === 'large-intestine' ? { color: '#c47c72', opacity: 0.52 } : null),
    move: (p) => {
      const i = ['cecum', 'ascending', 'transverse', 'descending', 'sigmoid', 'rectum'].indexOf(p.label ?? '');
      return (m, b, t) => {
        const pressure = wave(t, i, 6);
        m.scale.copy(b.scale);
        (m.material as MeshStandardMaterial).emissive.setRGB(0.2 * pressure, 0.07 * pressure, 0.04 * pressure);
      };
    },
    paths: [
      {
        points: [[-0.057, 0.145, 0.053], [-0.059, 0.262, 0.059], [-0.046, 0.332, 0.07], [0.024, 0.314, 0.059], [0.093, 0.337, 0.046], [0.098, 0.234, 0.03], [0.07, 0.115, 0.02], [0.011, 0.081, 0.018], [0, 0.036, -0.065]],
        width: 0.004,
        tint: '#e0ae7d',
        count: 3,
        speed: 0.12,
        bare: true,
      },
    ],
  },
  esophagus: {
    assets: ['digestive', 'respiratory'],
    cut: 0,
    look: (p) =>
      p.structure === 'esophagus' ? { color: '#c47c72', opacity: 0.5 } : p.structure === 'stomach' ? { color: '#b5665b', opacity: 0.3 } : p.structure === 'airways' && ['trachea', 'tracheal-rings', 'larynx'].includes(p.label ?? '') ? { color: '#dcd8c8', opacity: 0.16 } : null,
    frame: (p) => p.structure === 'esophagus' || p.structure === 'stomach',
    paths: [{ points: [[-0.002, 0.67, -0.004], [0.001, 0.6, -0.018], [0.004, 0.54, -0.024], [0.008, 0.47, -0.02], [0.016, 0.418, -0.006], [0.035, 0.395, 0.012]], width: 0.0055, tint: '#ffcb8a', count: 1, bare: true }],
  },
  stomach: {
    assets: ['digestive'],
    cut: 0,
    look: (p) =>
      p.structure === 'stomach' ? { color: '#c06a5c', opacity: 0.46 } : p.structure === 'esophagus' ? { color: '#c47c72', opacity: 0.4 } : p.structure === 'small-intestine' && p.label === 'duodenum' ? { color: '#c98a74', opacity: 0.5 } : null,
    frame: (p) => p.structure === 'stomach',
    move: (p) =>
      p.structure === 'stomach'
        ? (m, b, t) => {
            const s = Math.sin(t * 1.9);
            m.scale.set(b.scale.x * (1 - 0.02 * s), b.scale.y * (1 + 0.014 * s), b.scale.z * (1 - 0.02 * s));
          }
        : null,
    paths: [
      { points: [[0.018, 0.415, -0.008], [0.04, 0.398, 0.008], [0.078, 0.37, 0.02], [0.07, 0.335, 0.045], [0.035, 0.32, 0.06], [0.005, 0.33, 0.055], [-0.012, 0.343, 0.045]], width: 0.0036, tint: '#ffcb8a', count: 9, speed: 0.17, bare: true },
      { points: [[0.004, 0.33, 0.055], [0.03, 0.335, 0.05], [0.056, 0.35, 0.036]], width: 0.0024, tint: '#ffe2b8', count: 3, speed: 0.2, bare: true },
    ],
  },
  'small-intestine': {
    assets: ['digestive'],
    cut: 0,
    look: (p) => (p.structure === 'small-intestine' ? { color: { duodenum: '#d99a6c', jejunum: '#c9736a', ileum: '#a95e74' }[p.label ?? ''] ?? '#c47c72' } : p.structure === 'large-intestine' ? { color: '#8c7a78', opacity: 0.1 } : null),
    frame: (p) => p.structure === 'small-intestine',
    move: (p) => {
      const i = ['duodenum', 'jejunum', 'ileum'].indexOf(p.label ?? '');
      if (p.structure !== 'small-intestine') return null;
      return (m, b, t) => {
        const w = wave(t, i, 3, 0.7);
        (m.material as MeshStandardMaterial).emissive.setRGB(0.42 * w, 0.2 * w, 0.08 * w);
        m.scale.set(b.scale.x * (1 - 0.018 * w), b.scale.y * (1 + 0.012 * w), b.scale.z * (1 - 0.018 * w));
      };
    },
  },
  gallbladder: {
    assets: ['digestive'],
    cut: 0,
    look: (p) =>
      p.structure === 'gallbladder'
        ? { color: p.label === 'gallbladder' ? '#6e9a4c' : '#9fbf62', opacity: p.label === 'gallbladder' ? 0.72 : 0.85 }
        : p.structure === 'liver' && p.label !== 'ligaments'
          ? { color: '#863c39', opacity: 0.12 }
          : p.structure === 'small-intestine' && p.label === 'duodenum'
            ? { color: '#c98a74', opacity: 0.45 }
            : null,
    frame: (p) => p.structure === 'gallbladder',
    move: (p) =>
      p.label === 'gallbladder'
        ? (m, b, t) => {
            const s = (1 - Math.cos(t * 1.3)) * 0.5;
            m.scale.set(b.scale.x * (1 - 0.13 * s), b.scale.y * (1 - 0.13 * s), b.scale.z * (1 - 0.06 * s));
          }
        : null,
  },
  'urinary-tract': {
    assets: ['urinary'],
    cut: 0,
    look: (p) =>
      p.structure === 'urinary-tract'
        ? p.label === 'urethra'
          ? { color: '#d9a08d', opacity: 0.7 }
          : p.label === 'bladder'
            ? { color: '#c9796c', opacity: 0.55 }
            : { color: DUCT, opacity: 0.8 }
        : p.structure === 'kidneys' && p.label === 'capsule'
          ? { color: '#9b433e', opacity: 0.28 }
          : null,
    frame: (p) => p.structure === 'kidneys' || (p.structure === 'urinary-tract' && p.label !== 'urethra'),
    move: (p) =>
      p.label === 'bladder'
        ? (m, b, t) => {
            const fill = 0.5 + 0.5 * Math.sin(t * 0.7);
            m.scale.copy(b.scale).multiplyScalar(0.93 + 0.11 * fill);
          }
        : null,
  },
  eyes: {
    assets: ['nervous'],
    cut: 0.5,
    yaw: -1.35,
    look: (p, mid) => {
      if (p.structure !== 'eyes' || mid.x < 0 || p.label === 'conjunctiva' || p.label === 'muscles') return null;
      const c: Record<string, Look> = {
        sclera: { color: '#efe6da', cut: true },
        choroid: { color: '#7d3a34', cut: true },
        retina: { color: '#d9824f', cut: true },
        vitreous: { color: '#bfe0ea', opacity: 0.1 },
        aqueous: { color: '#bfe0ea', opacity: 0.14 },
        cornea: { color: '#cfeaf2', opacity: 0.35 },
        lens: { color: '#f4e8b8', opacity: 0.72 },
        iris: { color: '#5a7fa8', cut: true },
        macula: { color: '#ffd166' },
        'optic-disc': { color: '#ffe9b0' },
        'optic-nerve': { color: '#e9cf8f' },
      };
      return c[p.label ?? ''] ?? { color: '#c98a74', opacity: 0.6, cut: true };
    },
    frame: (p) => p.label === 'sclera',
  },
  brain: {
    assets: ['nervous'],
    cut: 0.5,
    look: (p) => {
      if (p.structure !== 'brain') return null;
      if (p.label === 'corpus-callosum') return { color: '#f2dfc0' };
      if (p.label === 'ventricles') return { color: '#6fb6d6', opacity: 0.7 };
      if (['thalamus', 'basal-nuclei', 'midbrain', 'pons', 'medulla', 'hippocampus'].includes(p.label ?? '')) return { color: '#b98a86' };
      return { color: p.label === 'white-matter' ? '#e8d6c4' : '#cf9a92', opacity: p.label === 'white-matter' ? 0.5 : 0.9, cut: true };
    },
    paths: [
      ...[0.036, 0.018, 0].map((z) => ({ points: [[-0.044, 0.876, z + 0.002], [-0.022, 0.862, z + 0.002], [-0.001, 0.854, z + 0.004], [0.021, 0.862, z + 0.002], [0.042, 0.876, z + 0.002]] as Pt[], width: 0.0009, tint: '#ffd27a', tidal: true })),
    ],
  },
  spleen: {
    assets: ['immune', 'cardio'],
    cut: 0.34,
    look: (p) =>
      p.structure === 'spleen'
        ? p.label === 'hilum'
          ? { color: '#a85a6a' }
          : { color: '#7c2f42', opacity: 0.6, cut: true }
        : p.structure === 'abdominal-vessels' && /^splenic/i.test(p.label ?? '')
          ? { color: /vein/i.test(p.label ?? '') ? '#5b7fc4' : '#d8453c' }
          : null,
  },
  thyroid: {
    assets: ['respiratory', 'cardio'],
    pack: true,
    cut: 0,
    look: (p) =>
      p.structure === 'thyroid'
        ? { color: p.label === 'parathyroid' ? '#e8c35a' : '#b4524a', opacity: 1 }
        : p.structure === 'airways' && ['trachea', 'tracheal-rings', 'larynx-cartilages'].includes(p.label ?? '')
          ? { color: '#dcd8c8', opacity: 0.75 }
          : /internal jugular vein/i.test(p.label ?? '')
            ? { color: '#5b7fc4', opacity: 0.75 }
            : /common carotid artery( b)?$/i.test(p.label ?? '')
              ? { color: '#d8453c', opacity: 0.75 }
              : null,
    frame: (p) => p.structure === 'thyroid' || /internal jugular/i.test(p.label ?? ''),
  },
  ear: {
    assets: [],
    pack: true,
    cut: 0,
    yaw: 0.35,
    look: (p, mid) =>
      p.structure !== 'ear' || mid.x > 0
        ? null
        : p.label === 'auricle'
          ? { color: '#d9a183', opacity: 0.42 }
          : p.label === 'eardrum'
            ? { color: '#f0c9a8', opacity: 0.85 }
            : p.label === 'ossicles'
              ? { color: '#f3ecd6' }
              : { color: '#c98a74', opacity: 0.7 },
    move: (p) =>
      p.label === 'ossicles' || p.label === 'eardrum'
        ? (m, b, t) => {
            m.position.x = b.position.x + 0.0007 * Math.sin(t * 14);
          }
        : null,
    paths: [
      { points: [[-0.116, 0.786, 0.016], [-0.092, 0.784, 0.014], [-0.072, 0.78, 0.01], [-0.056, 0.778, 0.0075]], width: 0.0013, tint: '#9fdcff', count: 7 },
      { points: [[-0.0545, 0.7815, 0.0078], [-0.05, 0.7815, 0.0072], [-0.045, 0.7815, 0.0068]], width: 0.0006, tint: '#ffd27a', count: 4, bare: true },
    ],
  },
  ovaries: {
    assets: ['reproductive'],
    cut: 0,
    look: (p) =>
      p.structure === 'ovaries'
        ? { color: '#d9a0a0', opacity: 0.72 }
        : p.structure === 'fallopian-tubes'
          ? { color: '#d9827a', opacity: 0.7 }
          : p.structure === 'uterus' && p.label !== 'ligaments'
            ? { color: '#a84a58', opacity: 0.5 }
            : null,
    // Yalnız kadın modelinde: yollar doğrudan kadın koordinatında
    paths: [{ points: [[-0.07, 0.066, -0.043], [-0.0715, 0.074, -0.05], [-0.0685, 0.08, -0.053], [-0.062, 0.066, -0.045], [-0.053, 0.05, -0.04], [-0.044, 0.042, -0.04], [-0.03, 0.042, -0.041], [-0.014, 0.036, -0.045]], width: 0.0011, tint: '#ffe7a0', count: 1, speed: 0.13, bare: true }],
  },
};

function airPaths(): Path[] {
  return [-1, 1].flatMap((sign): Path[] => [
    { points: [[0, 0.654, 0.02], [0, 0.584, 0.009], [0.004, 0.537, -0.009], [sign * 0.036, 0.505, -0.011], [sign * 0.073, 0.441, -0.008]], width: 0.0037, tint: AIR, tidal: true },
    { points: [[sign * 0.036, 0.505, -0.011], [sign * 0.054, 0.525, 0.008], [sign * 0.08, 0.545, 0.009]], width: 0.0023, tint: AIR, tidal: true },
  ]);
}

export const isFlowOrgan = (id: string): id is FlowOrgan => Object.hasOwn(SPECS, id);
export const flowAssets = (id: FlowOrgan): LoadableAsset[] => SPECS[id].assets;
export const flowNeedsPack = (id: FlowOrgan): boolean => !!SPECS[id].pack;

/** Boru biçimli parçanın orta çizgisi: köşeler verilen eksende dilimlenir, her dilimin merkezi alınır. */
export function centerline(part: ModelPart, axis: 'x' | 'y', slices = 10): Vector3[] {
  const pos = part.geometry.getAttribute('position');
  const min = part.box.min[axis];
  const span = Math.max(1e-6, part.box.max[axis] - min);
  const sum = Array.from({ length: slices }, () => ({ v: new Vector3(), n: 0 }));
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(part.matrix);
    const s = sum[Math.min(slices - 1, Math.max(0, Math.floor(((v[axis] - min) / span) * slices)))]!;
    s.v.add(v);
    s.n++;
  }
  return sum.filter((s) => s.n > 0).map((s) => s.v.divideScalar(s.n));
}

/** Yollar erkek referansında yazıldı; kadın modelinde aynı organın kutusuna taşınır. */
function placer(id: FlowOrgan, parts: ModelPart[], body: BodyModel): (p: Pt) => Vector3 {
  const own = id === 'airways' ? 'lungs' : id;
  const ref = REF[own];
  const box = new Box3();
  for (const p of parts) if (p.structure === own) box.union(p.box);
  return (p) => {
    if (body === 'male' || !ref || box.isEmpty()) return new Vector3(...p);
    return new Vector3(...([0, 1, 2] as const).map((i) => box.min.getComponent(i) + ((p[i] - ref[i]!) / (ref[i + 3]! - ref[i]!)) * (box.max.getComponent(i) - box.min.getComponent(i))));
  };
}

export type Route = Omit<Path, 'points'> & { points: Vector3[] };

/** Organın akış yolları, vücut koordinatlarında: elle yazılmış yollar + gerçek parçaların orta çizgileri. */
function routesOf(id: FlowOrgan, drawn: ModelPart[], place: (p: Pt) => Vector3): Route[] {
  const out: Route[] = [];
  const addPath = (points: Vector3[], p: Omit<Path, 'points'>) => void (points.length > 1 && out.push({ ...p, points }));
  for (const p of SPECS[id].paths ?? []) addPath(p.points.map(id === 'ovaries' ? (x) => new Vector3(...x) : place), p);

  // Gerçek parçanın orta çizgisinden türetilen yollar
  const line = (match: (p: ModelPart) => boolean, axis: 'x' | 'y') => drawn.filter(match).map((p) => centerline(p, axis));
  if (id === 'spleen') {
    const hub = drawn.find((p) => p.label === 'hilum')?.box.getCenter(new Vector3());
    const tail = hub ? [hub, hub.clone().add(new Vector3(0.012, 0.012, -0.012))] : [];
    for (const l of line((p) => /artery/i.test(p.label ?? ''), 'x')) addPath([...l, ...tail], { width: 0.0018, tint: '#ff8f7a', bare: true, count: 9, speed: 0.2 });
    for (const l of line((p) => /vein/i.test(p.label ?? ''), 'x')) addPath([...l, ...tail].reverse(), { width: 0.0018, tint: '#9fc0ff', bare: true, count: 9, speed: 0.16 });
  }
  if (id === 'urinary-tract') {
    const pelvis = drawn.filter((p) => p.label === 'renal-pelvis');
    const bladder = drawn.find((p) => p.label === 'bladder')?.box.getCenter(new Vector3());
    for (const u of drawn.filter((p) => p.label === 'ureter')) {
      const c = centerline(u, 'y', 14).reverse();
      const from = pelvis.map((p) => p.box.getCenter(new Vector3())).sort((a, b) => a.distanceTo(c[0]!) - b.distanceTo(c[0]!))[0];
      addPath([...(from ? [from] : []), ...c, ...(bladder ? [bladder] : [])], { width: 0.0024, tint: '#ffe08a', bare: true, count: 5, speed: 0.13 });
    }
  }
  if (id === 'gallbladder') {
    const sac = drawn.find((p) => p.label === 'gallbladder');
    const ducts = drawn.find((p) => p.label === 'bile-ducts');
    if (sac && ducts) {
      const mid = sac.box.getCenter(new Vector3());
      const c = centerline(ducts, 'y', 12).reverse();
      const join = c.reduce((a, b) => (b.distanceTo(mid) < a.distanceTo(mid) ? b : a));
      // Boyun: safra yollarına en yakın köşe; dip: ondan en uzak köşe
      const pos = sac.geometry.getAttribute('position');
      let neck = mid;
      let fundus = mid;
      const v = new Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(sac.matrix);
        if (neck === mid || v.distanceTo(join) < neck.distanceTo(join)) neck = v.clone();
        if (fundus === mid || v.distanceTo(join) > fundus.distanceTo(join)) fundus = v.clone();
      }
      addPath([fundus.lerp(mid, 0.3), mid, neck, ...c.slice(c.indexOf(join) + 1)], { width: 0.0014, tint: '#dff08e', bare: true, count: 10, speed: 0.2 });
    }
  }
  if (id === 'eyes') {
    const globe = drawn.find((p) => p.label === 'sclera')?.box;
    const lens = drawn.find((p) => p.label === 'lens')?.box.getCenter(new Vector3());
    const macula = drawn.find((p) => p.label === 'macula')?.box.getCenter(new Vector3());
    if (globe && lens && macula)
      for (const i of [-1, 0, 1]) {
        const y = lens.y + i * 0.0032;
        addPath([new Vector3(lens.x, y, globe.max.z + 0.018), new Vector3(lens.x, y, globe.max.z + 0.001), new Vector3(lens.x, lens.y + i * 0.0024, lens.z), macula], { width: 0.00022, tint: '#fff2b0', count: 4 });
      }
  }
  if (id === 'thyroid') {
    const gland = drawn.find((p) => p.structure === 'thyroid' && p.label !== 'parathyroid');
    for (const v of drawn.filter((p) => /jugular/i.test(p.label ?? ''))) {
      const c = centerline(v, 'y', 6).reverse();
      const side = Math.sign(c[0]!.x - (gland?.box.getCenter(new Vector3()).x ?? 0));
      if (!gland) continue;
      const g = gland.box.getCenter(new Vector3());
      const start = new Vector3(g.x + side * 0.014, g.y - 0.002, g.z);
      addPath([start, new Vector3(g.x + side * 0.02, g.y - 0.008, g.z - 0.004), ...c.filter((p) => p.y < g.y - 0.012)], { width: 0.001, tint: '#ffd27a', bare: true, count: 8, speed: 0.22 });
    }
  }
  if (id === 'ear') {
    // İç kulak (koklea): açık lisanslı gerçek model yok; şematik sarmal.
    const pts = Array.from({ length: 60 }, (_, i) => {
      const a = (i / 59) * Math.PI * 5;
      const rad = 0.0048 * (1 - (i / 59) * 0.8);
      return place([-0.0385, 0.7795, 0.0068]).add(new Vector3((i / 59) * 0.0038, Math.sin(a) * rad, Math.cos(a) * rad));
    });
    addPath(pts, { width: 0.0009, tint: '#a9b8ff', count: 5, speed: 0.3 });
  }
  return out;
}

/** Bütün vücut sahnesinde (kesitte) çizilecek akış yolları. */
export function bodyRoutes(id: string, parts: ModelPart[], body: BodyModel): Route[] {
  if (!isFlowOrgan(id)) return [];
  const drawn = parts.filter((p) => SPECS[id].look(p, p.box.getCenter(new Vector3())));
  return routesOf(id, drawn, placer(id, parts, body));
}

export function integrated(id: FlowOrgan, parts: ModelPart[], body: BodyModel = 'male') {
  const spec = SPECS[id];
  const group = new Group();
  const turn = new Group();
  const atlas = new Group();
  group.add(turn);
  turn.add(atlas);
  turn.rotation.y = spec.yaw ?? 0;
  const skin = new Plane(new Vector3(0, 0, -1), 9);
  const materials: MeshStandardMaterial[] = [];
  const updates: ((t: number, r: number) => void)[] = [];
  const extra = new Set<TubeGeometry | SphereGeometry>();
  const mat = (color: string, opacity = 1, clip = false) => {
    const m = new MeshStandardMaterial({ color, opacity, transparent: opacity < 1, depthWrite: opacity > 0.6, side: DoubleSide, roughness: 0.7 });
    if (clip) m.clippingPlanes = [skin];
    materials.push(m);
    return m;
  };

  const all = new Box3();
  const frame = new Box3();
  const main = new Box3();
  const drawn: ModelPart[] = [];
  for (const part of parts) {
    const look = spec.look(part, part.box.getCenter(new Vector3()));
    if (!look) continue;
    drawn.push(part);
    all.union(part.box);
    if (spec.frame?.(part)) frame.union(part.box);
    if (look.cut) main.union(part.box);
    const end = look.opacity ?? 1;
    const m = mat(look.color, end, look.cut);
    m.transparent = end < 1;
    const mesh = new Mesh(part.geometry, m);
    mesh.applyMatrix4(part.matrix);
    if (end < 0.2) mesh.renderOrder = 2;
    atlas.add(mesh);
    const base: Base = { scale: mesh.scale.clone(), position: mesh.position.clone() };
    const move = spec.move?.(part);
    // Ölçek hareketleri parçanın kendi merkezinden: aksi halde uzaktaki parça yerinden kayar
    const center = part.box.getCenter(new Vector3());
    updates.push((t, r) => {
      if (end < 1) m.opacity = 0.97 - (0.97 - end) * r;
      if (!move) return;
      mesh.position.copy(base.position);
      move(mesh, base, t);
      if (id !== 'lungs') {
        mesh.position.x += (center.x - base.position.x) * (1 - mesh.scale.x / base.scale.x);
        mesh.position.y += (center.y - base.position.y) * (1 - mesh.scale.y / base.scale.y);
        mesh.position.z += (center.z - base.position.z) * (1 - mesh.scale.z / base.scale.z);
      }
    });
  }
  if (frame.isEmpty()) frame.copy(all);
  const size = frame.getSize(new Vector3());
  const scale = 2.55 / Math.max(size.x, size.y, size.z, 0.001);
  const center = frame.getCenter(new Vector3());
  atlas.scale.setScalar(scale);
  atlas.position.copy(center).multiplyScalar(-scale);
  // Kesit: döndürülmüş sahnede, kesilen parçaların ön yüzünden başlar
  let front = 0;
  let depth = 0;
  if (!main.isEmpty()) {
    const b = main.clone().translate(center.clone().negate());
    b.min.multiplyScalar(scale);
    b.max.multiplyScalar(scale);
    turn.updateMatrix();
    b.applyMatrix4(turn.matrix);
    front = b.max.z;
    depth = b.max.z - b.min.z;
  }

  const place = placer(id, parts, body);
  const dot = new SphereGeometry(1, 10, 8);
  extra.add(dot);
  const addPath = (points: Vector3[], p: Omit<Path, 'points'>) => {
    if (points.length < 2) return;
    const curve = new CatmullRomCurve3(points.map((v) => v.clone().sub(center).multiplyScalar(scale)));
    const width = Math.max(0.014, p.width * scale);
    let channel: Mesh | null = null;
    if (!p.bare) {
      const geom = new TubeGeometry(curve, 48, width, 12, false);
      extra.add(geom);
      channel = new Mesh(geom, mat(p.tint, 0.42));
      turn.add(channel);
    }
    const glow = mat(p.tint);
    glow.emissive.copy(glow.color).multiplyScalar(0.55);
    // Akış, saydam organın içinden de seçilsin
    if (p.bare) {
      glow.depthTest = false;
      glow.transparent = true;
    }
    const count = p.count ?? 6;
    for (let i = 0; i < count; i++) {
      const d = new Mesh(dot, glow);
      if (p.bare) d.renderOrder = 5;
      turn.add(d);
      const k = p.bare ? 1 : 0.7;
      d.scale.set(width * k, width * k, width * k * 1.7);
      updates.push((t, r) => {
        const u = p.tidal ? (breath(t) * 0.86 + (i / count) * 0.14) % 1 : (t * (p.speed ?? 0.39) + i / count) % 1;
        curve.getPointAt(u, d.position);
        d.quaternion.setFromUnitVectors(Z, curve.getTangentAt(u));
        d.visible = r > 0.35;
        if (channel) channel.visible = r > 0.35;
      });
    }
  };
  for (const r of routesOf(id, drawn, place)) addPath(r.points, r);

  if (id === 'ovaries') {
    const o = drawn.find((p) => p.structure === 'ovaries' && p.box.getCenter(new Vector3()).x < 0);
    if (o) {
      const at = o.box.getCenter(new Vector3()).add(new Vector3(-0.001, 0.005, 0.002));
      const follicle = new Mesh(dot, mat('#ffe7a0', 0.55));
      follicle.position.copy(at.sub(center).multiplyScalar(scale));
      turn.add(follicle);
      updates.push((t) => follicle.scale.setScalar(scale * (0.0015 + 0.0035 * ((t * 0.13) % 1))));
    }
  }
  // "Yaklaş": kulakta kemikçikler, diğerlerinde organın ortası
  const ossicles = id === 'ear' ? drawn.filter((p) => p.label === 'ossicles').reduce((b, p) => b.union(p.box), new Box3()) : null;
  const near = ossicles && !ossicles.isEmpty() ? ossicles.getCenter(new Vector3()).sub(center).multiplyScalar(scale).applyEuler(turn.rotation) : undefined;
  return {
    group,
    near,
    coordinates: new Map<string, Vector3>(),
    update(t: number, r: number) {
      skin.constant = front + 0.02 - (depth * spec.cut + 0.02) * r;
      updates.forEach((f) => f(t, r));
    },
    dispose() {
      extra.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
const Z = new Vector3(0, 0, 1);
