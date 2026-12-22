import type { InsideId } from '../inside/registry';
import { INSIDE } from '../inside/registry';
import { type ActionTarget, LEVEL_DEPTH, type LevelView, levelOf, resolveScenes, structureOfInterior } from '../interiorNav';

/**
 * Ölçek rayı ve büyütme sayacı: bulunulan seviyenin yaklaşık gerçek boyu (metre).
 * Organın boyu 3B modelden ölçülür; doku, hücre ve molekül boyları tipik değerlerdir ("ölçek yaklaşık").
 */
export const BODY_SIZE = 1.7;
const CELL_SIZE = 2e-5;
const MOLECULE_SIZE = 1e-8;
const WALL_SIZE = 4e-3;

/** Doku/hücre sahnesinde görülen alanın tipik boyu (metre). */
const FIELD: Partial<Record<InsideId, number>> = {
  damar: 1e-4,
  alveol: 3e-4,
  nefron: 2e-4,
  lobul: 1e-3,
  adacik: 2e-4,
  folikul: 2e-4,
  ilik: 3e-4,
  kan: 5e-5,
  noron: 1e-4,
  retina: 3e-4,
  koklea: 9e-3,
  kalpkasi: 1e-4,
  sarkomer: 5e-5,
  osteon: 3e-4,
  mide: 1e-3,
  villus: 1e-3,
  deri: 2e-3,
  hucre: 2e-5,
  hormon: 1e-4,
  lenf: 1e-2,
  ovaryum: 3e-2,
  testis: 2e-4,
};
const TISSUE_NAME: Partial<Record<InsideId, string>> = {
  kalpkasi: 'Kas lifi',
  sarkomer: 'Kas lifi',
  nefron: 'Nefron',
  lobul: 'Lobül',
  alveol: 'Alveol',
  villus: 'Villus',
  osteon: 'Osteon',
  adacik: 'Adacık',
  folikul: 'Folikül',
  koklea: 'Koklea',
};

export const fieldOf = (id: InsideId): number => FIELD[id] ?? 1.5e-3;

/** Bir iç dünya basamağının görüş alanı (metre). organ: 3B modelden ölçülen en uzun kenar. */
export function sizeOf(v: LevelView, organ: number): number {
  if (v.micro) return CELL_SIZE;
  switch (v.level) {
    case 'wall':
      return v.scene.kind === 'inside' ? Math.min(organ / 4, fieldOf(v.scene.id)) : Math.min(organ / 4, WALL_SIZE);
    case 'tissue':
      return v.scene.kind === 'inside' ? Math.min(organ / 4, fieldOf(v.scene.id)) : Math.min(organ / 4, WALL_SIZE / 4);
    case 'cell':
      return CELL_SIZE;
    case 'molecule':
      return MOLECULE_SIZE;
    default:
      return organ;
  }
}

/** Boy yazısı: "1,7 m", "12 cm", "4 mm", "0,1 mm", "10 nm". */
export function formatSize(m: number): string {
  const f = (x: number) => (x >= 9.5 ? Math.round(x).toString() : x >= 0.095 ? (Math.round(x * 10) / 10).toString() : Number(x.toPrecision(1)).toString()).replace('.', ',');
  if (m > BODY_SIZE - 0.2 && m !== BODY_SIZE) return 'tüm vücut';
  if (m >= 1) return `${f(m)} m`;
  if (m >= 0.01) return `${f(m * 100)} cm`;
  if (m >= 1e-6) return `${f(m * 1000)} mm`;
  return `${f(m * 1e9)} nm`;
}

/** Büyütme yazısı: iki anlamlı basamak ("×120", "×6.000"). */
export function formatZoom(x: number): string {
  if (x < 10) return `×${(Math.round(x * 10) / 10).toString().replace('.', ',')}`;
  const p = 10 ** (Math.floor(Math.log10(x)) - 1);
  return `×${(Math.round(x / p) * p).toLocaleString('tr-TR')}`;
}

export interface RailNode {
  key: 'body' | 'organ' | 'tissue' | 'cell' | 'molecule';
  label: string;
  size: number;
  to?: ActionTarget;
}

/** Rayın durakları: yalnız bu iç dünyada gerçekten bulunan ölçekler. */
export function railNodes(v: LevelView, organ: number): RailNode[] {
  const { def } = v;
  const scenes = resolveScenes(def);
  const structure = structureOfInterior(def);
  const out: RailNode[] = [
    { key: 'body', label: 'Vücut', size: BODY_SIZE, to: structure ? { body: structure } : { bodyRoot: true } },
    { key: 'organ', label: 'Organ', size: organ, to: { stage: 0 } },
  ];
  const levels = def.stages.map(levelOf);
  const at = (test: (l: (typeof levels)[number]) => boolean) => levels.findIndex(test);
  const t = at((l) => l === 'tissue' || l === 'wall');
  if (t >= 0) {
    const inside = scenes.slice(t).find((s, k) => s.kind === 'inside' && (levels[t + k] === 'tissue' || levels[t + k] === 'wall'));
    const id = inside?.kind === 'inside' ? inside.id : undefined;
    out.push({ key: 'tissue', label: (id && TISSUE_NAME[id]) || 'Doku', size: Math.min(organ / 4, id ? fieldOf(id) : WALL_SIZE / 4), to: { stage: t } });
  }
  const c = at((l) => l === 'cell');
  if (c >= 0) out.push({ key: 'cell', label: 'Hücre', size: CELL_SIZE, to: { stage: c } });
  const m = at((l) => l === 'molecule');
  if (m >= 0) out.push({ key: 'molecule', label: 'Molekül', size: MOLECULE_SIZE, to: { stage: m } });
  return out;
}

/** Bulunulan durağın sırası. */
export function railIndex(v: LevelView, nodes: RailNode[]): number {
  const key: RailNode['key'] = v.level === 'molecule' ? 'molecule' : v.level === 'cell' ? 'cell' : v.level === 'tissue' || v.level === 'wall' ? 'tissue' : 'organ';
  const i = nodes.findIndex((n) => n.key === key);
  return i >= 0 ? i : 1;
}

/** Ray üzerindeki sürekli konum (0 … durak sayısı−1): geçiş sürerken imleç iki durak arasında yürür. */
export const railPosition = (from: number, to: number, u: number): number => from + (to - from) * u;

/* ------------------------------------------------------------------ dalış cümlesi */

const PASS: Partial<Record<InsideId, string>> = {
  damar: 'Damar duvarına yaklaşıyorsun. Kırmızı akıntı, tek tek alyuvarlara ayrılıyor.',
  alveol: 'Bronş dallarının ucuna iniyorsun. Süngerimsi doku, hava keseciklerine açılıyor.',
  nefron: 'Kabuğun içinden geçiyorsun. Düz görünen doku, kılcal yumaklara ve tüplere ayrılıyor.',
  lobul: 'Karaciğer dokusuna giriyorsun. Tek parça görünen organ, altıgen lobüllere ayrılıyor.',
  adacik: 'Enzim hücrelerinin arasından geçiyorsun. Aralarında hormon üreten adacıklar beliriyor.',
  folikul: 'Bezin içine giriyorsun. Doku, içi sıvı dolu küçük keseciklere ayrılıyor.',
  ilik: 'Kemiğin sert kabuğunu geçiyorsun. İçeride kan hücrelerinin doğduğu yumuşak ilik var.',
  kan: 'Damarın içine giriyorsun. Kırmızı sıvı, plazmada yüzen hücrelere ayrılıyor.',
  noron: 'Sinir dokusuna iniyorsun. Gri görünen doku, dallanan sinir hücrelerine ayrılıyor.',
  retina: 'Gözün arka duvarına yaklaşıyorsun. İnce tabaka, üst üste dizilmiş hücre sıralarına ayrılıyor.',
  koklea: 'İç kulağın sarmalına giriyorsun. Kemik kanalın içinde titreşimi duyan hücreler dizili.',
  kalpkasi: 'Kalbin duvarından geçiyorsun. Düz görünen et, yan yana dizilmiş liflere ayrılıyor.',
  sarkomer: 'Kas demetinin içine giriyorsun. Her lif, uç uca dizilmiş kasılma birimlerinden oluşuyor.',
  osteon: 'Kemiğin sert yüzeyinden geçiyorsun. İçeride damarların çevresine sarılmış halkalar var.',
  mide: 'Mide mukozasına iniyorsun. Kaygan yüzeyde, bezlere açılan küçük çukurlar beliriyor.',
  villus: 'Bağırsak duvarına yaklaşıyorsun. Kadife gibi yüzey, parmaksı çıkıntılara ayrılıyor.',
  deri: 'Derinin yüzeyinden geçiyorsun. Altında katmanlar, kılcallar ve bezler var.',
  hucre: 'Dokunun içinden tek bir hücreye iniyorsun. Zarın ardında çalışan küçük yapılar var.',
  hormon: 'Bez hücrelerinin arasına giriyorsun. Hormonlar buradan kana karışıyor.',
  lenf: 'Düğümün kapsülünden geçiyorsun. İçeride bağışıklık hücreleri bölgelere ayrılmış.',
  ovaryum: 'Yumurtalığın kabuğuna iniyorsun. Farklı büyüklükte foliküller beliriyor.',
  testis: 'Kapsülden geçiyorsun. İçeride spermin üretildiği kıvrımlı tübüller var.',
};

/** Dalış sırasında gösterilen tek cümle: nereden geçiliyor, ne beliriyor. */
export function passText(from: LevelView | null, to: LevelView | null, dir: 'in' | 'out'): string {
  if (dir === 'out' || !to) {
    if (!to || LEVEL_DEPTH[to.level] <= LEVEL_DEPTH.region) return 'Hücrelerden organın bütününe geri çekiliyorsun.';
    return 'Bir üst ölçeğe geri çekiliyorsun: ayrıntılar yeniden dokuya karışıyor.';
  }
  if (to.scene.kind === 'inside') {
    const own = PASS[to.scene.id];
    if (own) return own;
    if (INSIDE[to.scene.id].kind === 'atlas') return 'Yüzeyden içeri giriyorsun. Tek parça görünen doku, katmanlarına ayrılıyor.';
  }
  if (to.micro) return 'Dokunun içinden hücre ölçeğine iniyorsun.';
  if (to.scene.kind === 'wall') return 'Organın duvarına yaklaşıyorsun. İç yüzeyden dışa doğru katmanlar beliriyor.';
  if (from && LEVEL_DEPTH[from.level] >= LEVEL_DEPTH.interior) return 'Bir sonraki bölüme geçiyorsun.';
  return 'Organın yüzeyinden geçip içine giriyorsun.';
}
