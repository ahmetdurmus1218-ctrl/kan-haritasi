/**
 * "Bana anlat" — MR, BT, röntgen, ultrason gibi yazılı raporlar için. Rapor cümleleri konulara toplanır ve tıp
 * bilmeyen birinin anlayacağı hazır cümlelerle anlatılır: 1 Neresi? · 2 Ne demek? · 3 Ne yapmalıyım?
 * Kaynak YALNIZCA rapor metnidir; görüntü yorumlanmaz, raporda yazmayan şey eklenmez. Uygulamanın anlayamadığı
 * cümle "normal" sayılmaz, ayrıca söylenir. Konum bulgu cümlesindeki anatomik sözcükten gelir.
 */
import { normalizeText, structureById } from '@kh/catalog';
import { type ImagingFinding, affirmedText } from './imagingFindings';
import type { ImagingStudy } from './imagingStudies';
import type { MeasureResult } from './imagingMeasurements';

/** urgent: bugün başvur · soon: randevuyu geciktirme · talk: sıradaki görüşmede konuş */
export type StoryLevel = 'urgent' | 'soon' | 'talk';

export interface ImagingTopic {
  id: string;
  title: string;
  short: string;
  level: StoryLevel;
  /** Rapor kesin söylemiyor ("şüpheli", "olabilir"). */
  uncertain: boolean;
  /** 3B sahne: yapı, bölümler, omurga seviyeleri ("L4–L5"; tek harf: o bölgenin bütün omurları), taraf. Yer belli değilse structure yok. */
  view: { structure?: string; parts?: string[]; levels?: string[]; /** Modeldeki Türkçe parça adında aranır. */ names?: string[]; side?: 'left' | 'right' };
  structureName: string;
  where: string;
  place: string;
  meaning: string;
  /** Aynı cümlelerde geçen diğer sözcükler. */
  also: string[];
  /** Ölçü günlük bir nesneyle karşılaştırılabilir (nodül, kist, taş gibi sınırlı alanlar). */
  sizeMm?: number;
  ask: string[];
  urgentSigns: string;
  findings: ImagingFinding[];
  measures: MeasureResult[];
}

/* ------------------------------------------------------------------ yer adları */

/** [tarafsız, taraflı]: {s} → sağ/sol. */
type Loc = [string, string?];
const LOC: Record<string, Loc> = {
  brain: ['Beyninde', 'Beyninin {s} tarafında'],
  'brain|frontal': ['Beyninin ön bölümünde', 'Beyninin {s} ön bölümünde'],
  'brain|parietal': ['Beyninin tepe bölümünde', 'Beyninin {s} tepe bölümünde'],
  'brain|temporal': ['Beyninin şakak bölümünde', 'Beyninin {s} şakak bölümünde'],
  'brain|occipital': ['Beyninin arka bölümünde', 'Beyninin {s} arka bölümünde'],
  'brain|cerebellum': ['Beyinciğinde', 'Beyinciğinin {s} yarısında'],
  'brain|ventricles': ['Beynindeki sıvı boşluklarında'],
  'brain|white-matter': ['Beyninin iç bağlantı liflerinde', 'Beyninin {s} iç bağlantı liflerinde'],
  'brain|corpus-callosum': ['Beyninin iki yarısını bağlayan köprüde'],
  'brain|thalamus': ['Beyninin derin bölümünde', 'Beyninin {s} derin bölümünde'],
  'brain|hippocampus': ['Beyninin hafıza bölgesinde', 'Beyninin {s} hafıza bölgesinde'],
  'brain|basal-nuclei': ['Beyninin derin bölümünde', 'Beyninin {s} derin bölümünde'],
  'brain|insula': ['Beyninin derin bölümünde', 'Beyninin {s} derin bölümünde'],
  'brain|amygdala': ['Beyninin derin bölümünde', 'Beyninin {s} derin bölümünde'],
  'brain|pons': ['Beyin sapında'],
  'brain|medulla': ['Beyin sapında'],
  'brain|midbrain': ['Beyin sapında'],
  pituitary: ['Hipofiz bezinde'],
  eyes: ['Gözünde', '{S} gözünde'],
  ear: ['Kulağında', '{S} kulağında'],
  airways: ['Solunum yolunda'],
  thyroid: ['Tiroidinde', 'Tiroidinin {s} yarısında'],
  'carotid-arteries': ['Boyun damarında', '{S} boyun damarında'],
  lungs: ['Akciğerinde', '{S} akciğerinde'],
  'lungs|right-upper': ['Sağ akciğerinin üst kısmında'],
  'lungs|right-middle': ['Sağ akciğerinin orta kısmında'],
  'lungs|right-lower': ['Sağ akciğerinin alt kısmında'],
  'lungs|left-upper': ['Sol akciğerinin üst kısmında'],
  'lungs|left-lower': ['Sol akciğerinin alt kısmında'],
  'lungs|hilum': ['Akciğer kökünde', '{S} akciğer kökünde'],
  heart: ['Kalbinde'],
  'heart|mitral': ['Kalbinin mitral kapağında'],
  'heart|tricuspid': ['Kalbinin triküspit kapağında'],
  'heart|aortic-valve': ['Kalbinin aort kapağında'],
  aorta: ['Aort damarında'],
  'coronary-arteries': ['Kalbini besleyen damarlarda'],
  liver: ['Karaciğerinde'],
  gallbladder: ['Safra kesende'],
  'gallbladder|bile-ducts': ['Safra yollarında'],
  pancreas: ['Pankreasında'],
  spleen: ['Dalağında'],
  adrenals: ['Böbreküstü bezinde', '{S} böbreküstü bezinde'],
  kidneys: ['Böbreğinde', '{S} böbreğinde'],
  'urinary-tract': ['İdrar yollarında'],
  'urinary-tract|renal-pelvis': ['Böbreğinde', '{S} böbreğinde'],
  'urinary-tract|ureter': ['İdrar kanalında', '{S} idrar kanalında'],
  'urinary-tract|bladder': ['İdrar torbanda'],
  esophagus: ['Yemek borunda'],
  stomach: ['Midende'],
  'small-intestine': ['İnce bağırsağında'],
  'small-intestine|duodenum': ['On iki parmak bağırsağında'],
  'large-intestine': ['Kalın bağırsağında'],
  'large-intestine|cecum': ['Kalın bağırsağının başında'],
  uterus: ['Rahminde'],
  'uterus|cervix': ['Rahim ağzında'],
  ovaries: ['Yumurtalığında', '{S} yumurtalığında'],
  'fallopian-tubes': ['Yumurtalık tüpünde', '{S} yumurtalık tüpünde'],
  prostate: ['Prostatında'],
  testes: ['Testisinde', '{S} testisinde'],
  'male-genitals': ['Meni keseciğinde'],
  breasts: ['Memende', '{S} memende'],
  'lymph-node': ['Lenf bezlerinde'],
  knee: ['Dizinde', '{S} dizinde'],
  'knee|meniscus': ['Dizindeki menisküste', '{S} dizindeki menisküste'],
  'knee|acl': ['Dizindeki ön çapraz bağda', '{S} dizindeki ön çapraz bağda'],
  'knee|pcl': ['Dizindeki arka çapraz bağda', '{S} dizindeki arka çapraz bağda'],
  'knee|collateral': ['Dizindeki yan bağda', '{S} dizindeki yan bağda'],
  'knee|cartilage': ['Dizindeki kıkırdakta', '{S} dizindeki kıkırdakta'],
  'spinal-cord': ['Omuriliğinde'],
  bones: ['Kemiğinde', '{S} taraftaki kemiğinde'],
  'bones|spine': ['Omurganda'],
  'bones|pelvis': ['Kalçanda', '{S} kalçanda'],
  'bones|ribcage': ['Göğüs kafesinde', 'Göğüs kafesinin {s} tarafında'],
  'bones|skull': ['Kafatasında'],
};
/** Konum sözlüğündeki ada göre: aynı yapının farklı yerleri. */
const LOC_BY_LABEL: { id: string; re: RegExp; loc: Loc; parts?: string[] }[] = [
  { id: 'sinus', re: /paranazal/, loc: ['Yüz sinüslerinde', '{S} yüz sinüsünde'], parts: ['sinuses', 'nasal-cavity'] },
  { id: 'girtlak', re: /girtlak/, loc: ['Gırtlağında'], parts: ['larynx', 'larynx-cartilages', 'epiglottis'] },
  { id: 'nefes-borusu', re: /soluk borusu/, loc: ['Nefes borunda'], parts: ['trachea', 'tracheal-rings'] },
  { id: 'orta', re: /mediasten/, loc: ['Göğsünün orta bölümünde'] },
  { id: 'omuz', re: /omuz/, loc: ['Omzunda', '{S} omzunda'], parts: ['humerus-r', 'humerus-l', 'shoulder-r', 'shoulder-l'] },
  { id: 'uyluk', re: /uyluk/, loc: ['Uyluk kemiğinde', '{S} uyluk kemiğinde'], parts: ['femur-r', 'femur-l'] },
  { id: 'bacak', re: /bacak kemik/, loc: ['Bacağında', '{S} bacağında'], parts: ['leg-r', 'leg-l'] },
  { id: 'ayak', re: /ayak kemik/, loc: ['Ayağında', '{S} ayağında'], parts: ['foot-r', 'foot-l'] },
  { id: 'on-kol', re: /on kol/, loc: ['Ön kolunda', '{S} ön kolunda'], parts: ['forearm-r', 'forearm-l'] },
  { id: 'el', re: /el kemik/, loc: ['Elinde', '{S} elinde'], parts: ['hand-r', 'hand-l'] },
];
/**
 * Tek tek sinüsler. Üst çene (maksiller) sinüsü modelde ayrı bir parça değil: içinde bulunduğu kemik gösterilir
 * ve bu, ekranda yazılır.
 */
const SINUS: { id: string; re: RegExp; loc: Loc; names: string[]; bone?: true }[] = [
  { id: 'maksiller', re: /\bmaksiller/, loc: ['Elmacıklarının altındaki sinüslerde', '{S} elmacığının altındaki sinüste'], names: ['üst çene kemiği'], bone: true },
  { id: 'frontal', re: /\bfrontal sinus/, loc: ['Alın sinüsünde'], names: ['alın sinüsü'] },
  { id: 'etmoid', re: /\betmoid/, loc: ['Gözlerinin arasındaki sinüslerde'], names: ['etmoid'] },
  { id: 'sfenoid', re: /\bsfenoid/, loc: ['Burnunun arkasındaki sinüste'], names: ['kama kemiği sinüsü'] },
];

/** Cümlede yer yazmıyorsa belgenin bölgesi söylenir; tek organ olmayan bölgede 3B'de organ seçilmez. */
const REGION_LOC: Record<string, [string, boolean]> = {
  beyin: ['Beyninde', true],
  hipofiz: ['Hipofiz bezinde', true],
  goz: ['Gözünde', true],
  kulak: ['Kulağında', true],
  sinus: ['Yüz sinüslerinde', true],
  boyun: ['Boynunda', false],
  tiroid: ['Tiroidinde', true],
  servikal: ['Boynunda', true],
  torakal: ['Sırtında', true],
  lomber: ['Belinde', true],
  omurga: ['Omurganda', true],
  toraks: ['Göğsünde', false],
  kalp: ['Kalbinde', true],
  meme: ['Memende', true],
  batin: ['Karnında', false],
  karaciger: ['Karaciğerinde', true],
  bobrek: ['Böbreklerinde', true],
  pelvis: ['Leğen bölgende', false],
  prostat: ['Prostatında', true],
  rahim: ['Rahminde', true],
  omuz: ['Omzunda', false],
  dirsek: ['Dirseğinde', false],
  el: ['Elinde', false],
  kalca: ['Kalçanda', false],
  diz: ['Dizinde', true],
  ayak: ['Ayağında', false],
  kemik: ['Kemiklerinde', false],
  damar: ['Damarında', false],
  'yemek-borusu': ['Yemek borunda', true],
  mide: ['Midende', true],
  kolon: ['Kalın bağırsağında', true],
};
const SPINE_LOC: Record<string, string> = { C: 'Boynunda', T: 'Sırtında', L: 'Belinde', S: 'Kuyruk sokumunda' };
const SPINE_PART: Record<string, string> = { cervical: 'C', thoracic: 'T', lumbar: 'L', sacral: 'S' };

const BOTH: Record<string, string> = { lungs: 'Akciğerlerinde', kidneys: 'Böbreklerinde', 'urinary-tract|renal-pelvis': 'Böbreklerinde', ovaries: 'Yumurtalıklarında', breasts: 'Memelerinde', eyes: 'Gözlerinde', knee: 'Dizlerinde', testes: 'Testislerinde', adrenals: 'Böbreküstü bezlerinde' };

const capital = (s: string) => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);
const withSide = ([plain, sided]: Loc, side: ImagingFinding['side']): string => {
  if (!sided || (side !== 'left' && side !== 'right')) return plain;
  const s = side === 'left' ? 'sol' : 'sağ';
  return sided.replace('{s}', s).replace('{S}', capital(s));
};

interface Spot {
  /** Aynı yer sayılacak bulguların anahtarı. */
  key: string;
  loc: string;
  view: ImagingTopic['view'];
  /** Aynı konuda farklı yerler birleşince kullanılan genel yer. */
  base: string;
  structure?: string;
  /** "Neresi" adımındaki açıklamanın yerine geçer. */
  place?: string;
}

const oneSide = (side: ImagingFinding['side']) => (side === 'left' || side === 'right' ? side : undefined);

function spotOf(f: ImagingFinding, region: string | undefined): Spot {
  const side = oneSide(f.side);
  const letter = f.level?.[0] ?? (f.structure === 'spinal-cord' && f.part ? SPINE_PART[f.part] : undefined);
  // Omurga cümlesi (disk, omur, seviye): omuriliğin kendisi değil, o omurlar gösterilir
  if (letter && SPINE_LOC[letter]) {
    const loc = SPINE_LOC[letter]!;
    return { key: `spine-${letter}`, loc: !f.level ? loc : f.level.includes('–') ? `${loc}, ${f.level.replace('–', ' ile ')} arasında` : `${loc}ki ${f.level} omurunda`, base: loc, view: { structure: 'bones', parts: ['spine'], levels: [f.level ?? letter] }, structure: 'bones' };
  }
  if (f.located !== 'text' || !f.structure) {
    const known = region ? REGION_LOC[region] : undefined;
    const structure = known?.[1] ? f.structure : undefined;
    const l = region === 'lomber' ? 'L' : region === 'servikal' ? 'C' : region === 'torakal' ? 'T' : undefined;
    if (l) return { key: `spine-${l}`, loc: known![0], base: known![0], view: { structure: 'bones', parts: ['spine'], levels: [l] }, structure: 'bones' };
    const loc = known?.[0] ?? 'Çekilen bölgede';
    return { key: structure ?? `bolge-${region ?? 'yok'}`, loc, base: loc, view: structure ? { structure, ...(side ? { side } : {}) } : {}, ...(structure ? { structure } : {}) };
  }
  const text = normalizeText(f.text);
  const sinuses = f.structure === 'airways' ? SINUS.filter((x) => x.re.test(text)) : [];
  if (sinuses.length === 1) {
    const x = sinuses[0]!;
    const inBone = 'Bu sinüs, elmacık kemiğinin altında, ışıklı üst çene kemiğinin içindeki hava boşluğudur. Modelde ayrı bir parçası olmadığı için kemiği gösteriyorum.';
    return {
      key: `airways-${x.id}`,
      loc: withSide(x.loc, f.side),
      base: x.loc[0],
      view: { structure: x.bone ? 'bones' : 'airways', parts: x.bone ? ['skull'] : ['sinuses'], names: x.names, ...(side ? { side } : {}) },
      structure: 'airways',
      ...(x.bone ? { place: inBone } : {}),
    };
  }
  const label = normalizeText(f.where ?? '');
  const named = f.structure === 'bones' || f.structure === 'airways' || f.structure === 'lungs' ? LOC_BY_LABEL.find((x) => x.re.test(label)) : undefined;
  const generic = LOC[f.structure];
  const l = named?.loc ?? LOC[`${f.structure}|${f.part ?? ''}`] ?? generic;
  const parts = named?.parts ?? (f.part ? [f.part] : undefined);
  const both = f.side === 'both' ? (BOTH[`${f.structure}|${f.part ?? ''}`] ?? BOTH[f.structure]) : undefined;
  const loc = both ? both : l ? withSide(l, f.side) : `${f.where ?? structureById.get(f.structure)?.nameTr ?? 'Bu bölge'} için raporda`;
  return {
    key: named ? `${f.structure}-${named.id}` : f.structure === 'urinary-tract' && f.part === 'renal-pelvis' ? 'kidneys' : f.structure,
    loc,
    base: named?.loc[0] ?? generic?.[0] ?? loc,
    view: { structure: f.structure, ...(parts ? { parts } : {}), ...(side ? { side } : {}) },
    structure: f.structure,
  };
}

/* ------------------------------------------------------------------ konular */

interface Ctx {
  structure: string | undefined;
  spine: boolean;
  norm: string;
}
interface Theme {
  id: string;
  re: RegExp;
  when?: (c: Ctx) => boolean;
  /** "Beyninde …" cümlesini tamamlar. */
  what: string;
  /** Yerle birlikte bozuk duracaksa cümlenin tamamı (yer adı, "sağ/sol" ve yapı adıyla). */
  full?: (loc: string, side: 'Sağ ' | 'Sol ' | '', name: string) => string;
  short: string;
  meaning: string;
  level?: StoryLevel;
  /** Sınırlı alan: ölçüsü bir nesneyle karşılaştırılabilir. */
  focal?: boolean;
  ask?: string[];
}

const OLD = /\b(eski|kronik|sekel|gecirilmis|onceden bilinen)/;
const fresh = (c: Ctx) => !OLD.test(c.norm);
const isBrain = (c: Ctx) => c.structure === 'brain';
const NOT_ALONE = 'Raporu yazan hekim bunu görüntüde görmüş; sana ne ifade ettiğini şikâyetlerin ve muayenenle birlikte hekimin söyler.';

/** Sıra önemlidir: önce beklememesi gerekenler, sonra daha özgül sözcükler. */
const THEMES: Theme[] = [
  /* ---- bugün */
  { id: 'pnomotoraks', re: /\bpnomotoraks/, level: 'urgent', what: 'zarların arasına hava kaçtığı yazıyor', full: (_, side) => capital(`${side.toLocaleLowerCase('tr')}akciğerinin çevresine hava kaçtığı yazıyor`), short: 'Hava kaçağı', meaning: 'Akciğeri saran iki zarın arasına hava girince akciğer tam açılamaz. Küçükse kendiliğinden düzelebilir ama bunun kararını hekim muayeneyle verir.', ask: ['Hava kaçağının büyüklüğü ne, tedavi gerekiyor mu?', 'Uçağa binmem ya da ağır kaldırmam sakıncalı mı?'] },
  { id: 'emboli', re: /\bemboli|\bdolum defekt/, when: fresh, level: 'urgent', what: 'bir damarda pıhtı olabileceği yazıyor', full: (loc) => (/kciğer/.test(loc) ? 'Akciğer damarında pıhtı olabileceği yazıyor' : `${loc} bir damarda pıhtı olabileceği yazıyor`), short: 'Damarda pıhtı', meaning: 'Pıhtı, kanın geçtiği yolu daraltır ya da kapatır. Hızlı değerlendirilmesi ve çoğu kez hemen ilaç başlanması gerekir.', ask: ['Kan sulandırıcı tedaviye hemen başlanacak mı?', 'Pıhtının nedeni araştırılacak mı?'] },
  { id: 'diseksiyon', re: /\bdiseksiyon|\bintimal flep/, when: fresh, level: 'urgent', what: 'damar duvarında bir yırtılma yazıyor', full: (loc) => (/damarında$/.test(loc) ? `${loc.replace(/ında$/, 'ının')} duvarında yırtılma yazıyor` : `${loc} damar duvarında yırtılma yazıyor`), short: 'Damar duvarı', meaning: 'Damarın iç tabakası ayrılmış ve kan duvarın içine girmiş olabilir. Bu, hastanede hemen değerlendirilmesi gereken bir durumdur.' },
  { id: 'beyin-kanama', re: /\bkanama|\bhemoraji|\bhematom/, when: (c) => isBrain(c) && fresh(c) && !/\bmikro/.test(c.norm), level: 'urgent', what: 'bir kanama yazıyor', short: 'Kanama', meaning: 'Damardan sızan kan bir yerde toplanmış. Yeri, büyüklüğü ve ne kadar yeni olduğu tedaviyi belirler; bu yüzden hemen değerlendirilmelidir.' },
  { id: 'inme', re: /\bdifuzyon kisitla|\b(e|i)nfarkt|\bakut iskemi/, when: (c) => isBrain(c) && fresh(c) && !/\blakun/.test(c.norm), level: 'urgent', what: 'bir bölgenin kansız kalmış olabileceği yazıyor', short: 'Kan akışı', meaning: 'Beynin bir bölümüne yeterli kan gitmediğinde o bölge MR’da farklı görünür. Yeni olmuşsa her saat önemlidir.' , ask: ['Bu değişiklik yeni mi, eski mi?', 'Damarlarımın ve kalbimin de incelenmesi gerekiyor mu?'] },
  { id: 'hidrosefali', re: /\bhidrosefali/, when: fresh, level: 'urgent', what: 'sıvı birikmesi yazıyor', short: 'Beyin sıvısı', meaning: 'Beynin içinde ve çevresinde dolaşan sıvı fazla birikmiş ve boşluklar genişlemiş. Nedeni ve ne hızla olduğu önemlidir.' },
  { id: 'apandisit', re: /\bapandisit/, level: 'urgent', what: 'apandis iltihabı yazıyor', short: 'Apandis', meaning: 'Apandis, kalın bağırsağın başındaki küçük bir uzantıdır. İltihaplandığında çoğu kez aynı gün cerrahi değerlendirme gerekir.', ask: ['Bugün cerraha görünmem gerekiyor mu?', 'O zamana kadar yiyip içebilir miyim?'] },
  { id: 'delinme', re: /\bperforasyon|\bserbest hava/, level: 'urgent', what: 'olmaması gereken yerde hava yazıyor', short: 'Serbest hava', meaning: 'Mide ya da bağırsak duvarında bir delik olduğunda dışarı hava kaçabilir. Hastanede hemen değerlendirilmelidir. Yeni ameliyat olduysan bu beklenen bir görüntü de olabilir.' },
  { id: 'kolesistit', re: /\bkolesistit/, when: fresh, level: 'urgent', what: 'iltihap yazıyor', short: 'Safra kesesi iltihabı', meaning: 'Safra kesesi çoğunlukla bir taş yolu kapattığında iltihaplanır. Ateş ve ağrı varsa beklememek gerekir.' },
  { id: 'pankreatit', re: /\bpankreatit/, when: fresh, level: 'urgent', what: 'iltihap yazıyor', short: 'Pankreas iltihabı', meaning: 'Pankreas tahriş olup şişmiş. En sık nedenleri safra taşı ve alkoldür; kan tahliliyle birlikte hemen değerlendirilir.' },
  { id: 'tikanma', re: /\bileus|\bbagirsak tikan/, level: 'urgent', what: 'geçişin durduğu yazıyor', short: 'Bağırsak geçişi', meaning: 'Bağırsaktan geçiş yavaşlamış ya da durmuş görünüyor. Kusma ve gaz çıkaramama varsa acildir.' },
  { id: 'sinir-basi', re: /\bkauda ekina\w* .*bas|\bkord bas|\bmiyelopati/, level: 'urgent', what: 'sinirlere bası yazıyor', short: 'Sinir basısı', meaning: 'Omurga kanalındaki sinir demetine ya da omuriliğe baskı var. İdrar tutamama, kasıkta uyuşma ya da bacaklarda güç kaybı varsa beklenmez.' },
  /* ---- randevuyu geciktirme */
  { id: 'kotu-huylu', re: /\bmetasta|\bkarsinom|\bmalign|\bspikul|\b(bi|ti|pi|li|o)[ -]?rads ?(kategori ?)?[456]\b/, when: (c) => !/\bbenign\b/.test(c.norm) || /\bmetasta|\bkarsinom/.test(c.norm), level: 'soon', focal: true, what: 'yakında hekiminle konuşman gereken bir bulgu yazıyor', short: 'Yakında görüş', meaning: 'Rapordaki sözcükler, radyoloğun kötü huylu bir olasılığı araştırmak istediğini anlatıyor. Bu kesin tanı değildir; kesin yanıt çoğunlukla küçük bir parça alınıp incelenmesiyle bulunur. Hekimine bir yakınınla gitmek iyi olur.', ask: ['Kesin sonuç için hangi inceleme gerekiyor ve ne zaman yapılacak?', 'Bunun iyi huylu olma olasılığı var mı?', 'Hangi bölüme başvurmalıyım?'] },
  { id: 'kitle', re: /\bkitle(?! etkisi)|\btumor/, level: 'soon', focal: true, what: 'bir kitle yazıyor', short: 'Kitle', meaning: '“Kitle”, çevresinden farklı duran ve yer kaplayan doku demektir; kanser demek değildir, iyi huylu da olabilir. Ne olduğunu anlamak için çoğunlukla başka bir çekim ya da küçük bir parça gerekir.', ask: ['Ne olabilir, kesin olarak nasıl anlaşılacak?', 'Ek çekim ya da parça alınması gerekiyor mu?', 'Hangi bölüme başvurmalıyım?'] },
  { id: 'anevrizma', re: /\banevrizma/, level: 'soon', what: 'damarda balonlaşma yazıyor', full: (loc) => (/damar/.test(loc) ? `${loc} balonlaşma yazıyor` : `${loc} damar balonlaşması yazıyor`), short: 'Damar genişlemesi', meaning: 'Damar duvarı zayıfladığı yerde balon gibi genişler. Küçükken çoğu kez yalnızca izlenir; karar genişliğe ve büyüme hızına göre verilir. Tansiyonun düzende olması önemlidir.', ask: ['Çapı takip sınırında mı, ameliyat sınırında mı?', 'Ne sıklıkla ölçülmeli?', 'Tansiyonum kaç olmalı?'] },
  { id: 'tromboz', re: /\btromb/, when: fresh, level: 'soon', what: 'damarda pıhtı yazıyor', full: (loc) => (/damar/.test(loc) ? `${loc} pıhtı yazıyor` : `${loc} damar içinde pıhtı yazıyor`), short: 'Damarda pıhtı', meaning: 'Damarın içinde kan pıhtılaşmış. Yerine göre kan sulandırıcı gerekebilir; bu yüzden bu sonucu bekletme.' },
  { id: 'kirik', re: /\bfraktur|\bkirik|\bfissur/, when: fresh, level: 'soon', what: 'bir kırık ya da çatlak yazıyor', short: 'Kırık', meaning: 'Kemiğin bütünlüğü bozulmuş. Yeni mi eski mi olduğu ve kayıp kaymadığı tedaviyi belirler. Belirgin bir darbe yoksa kemik erimesi de araştırılır.', ask: ['Kırık yeni mi, eski mi?', 'Üstüne basabilir ya da kullanabilir miyim?', 'Kemik yoğunluğu ölçümü gerekiyor mu?'] },
  { id: 'abse', re: /\babse/, level: 'soon', what: 'iltihap toplanması (apse) yazıyor', short: 'Apse', meaning: 'Vücut bir enfeksiyonu çevreleyip içinde iltihap biriktirmiş. Antibiyotik, bazen de boşaltma gerekir.' },
  { id: 'zaturre', re: /\bkonsolidasyon|\bpnomoni|\binfiltra/, level: 'soon', what: 'havanın yerini sıvı ya da iltihabın aldığı bir alan yazıyor', short: 'Akciğerde dolu alan', meaning: 'Normalde hava dolu olan kesecikler sıvı ya da iltihapla dolmuş. En sık nedeni zatürredir. Ateş ve öksürükle birlikteyse tedavi geciktirilmez.', ask: ['Bu bir zatürre mi, antibiyotik gerekiyor mu?', 'İyileştiğini görmek için ne zaman yeniden film çekilmeli?'] },
  { id: 'kanama', re: /\bkanama|\bhemoraji|\bhematom/, when: fresh, level: 'soon', what: 'kan toplanması yazıyor', short: 'Kan toplanması', meaning: 'Damardan sızan kan bir yerde birikmiş. Darbe, ameliyat ya da kan sulandırıcılar neden olabilir.' },
  /* ---- konuş */
  { id: 'inme-izi', re: /\b(e|i)nfarkt|\bsekel|\blakun|\bensefalomalazi/, when: isBrain, what: 'eskiden kalmış bir iz yazıyor', short: 'Eski iz', meaning: 'Beynin küçük bir bölgesi geçmişte kansız ya da hasarlı kalmış ve yerinde iz bırakmış. Yeni bir olay demek değildir; ama tansiyon, şeker, kolesterol ve kalp ritminin gözden geçirilmesi gerekir.', ask: ['Bu iz ne zaman oluşmuş olabilir?', 'Yeniden olmaması için ne yapmalıyım?'] },
  { id: 'iz', re: /\bsekel|\bfibro(tik|zis)/, what: 'eskiden kalmış bir iz yazıyor', short: 'Eski iz', meaning: 'Geçirilmiş bir enfeksiyon ya da iltihap iyileşirken iz bırakabilir; ciltteki yara izi gibi düşünebilirsin. Çoğunlukla tedavi gerekmez.', ask: ['Bu iz eskiden geçirdiğim bir hastalıktan mı?', 'Önceki filmlerimle karşılaştırılmalı mı?'] },
  { id: 'demiyelin', re: /\bdemiyelin/, level: 'soon', what: 'sinir kılıfıyla ilgili bir değişiklik yazıyor', short: 'Sinir kılıfı', meaning: 'Sinir lifleri kablo gibi bir kılıfla sarılıdır. Rapor bu kılıfta değişiklik olabileceğini söylüyor. Birçok nedeni vardır; ayrımı nöroloji hekimi muayene ve ek testlerle yapar.', ask: ['Nöroloji muayenesi gerekiyor mu?', 'İlaçlı (kontrastlı) MR ya da başka bir test gerekiyor mu?'] },
  { id: 'beyaz-odak', re: /\bhiperintens|\bgliozis|\bgliotik|\bmikroanjiyo?pat|\bmikroanjiopat|\biskemik|\bfazekas|\blo?koaraio/, when: isBrain, what: 'küçük, farklı görünen noktalar yazıyor', short: 'Küçük noktalar', meaning: 'Bu noktalar MR’da çevresinden biraz daha parlak görünür. Yaş, migren, tansiyon ve küçük damar değişiklikleri bunu yapabilir; birçok kişide şikâyet vermeden bulunur. Tek başına bir hastalığın adı değildir.', ask: ['Bu noktaların olası nedeni ne, şikâyetlerimle ilgili mi?', 'Kontrol MR gerekiyor mu, ne zaman?', 'Tansiyon, şeker ve kolesterolüme bakılmalı mı?'] },
  { id: 'atrofi', re: /\batrofi|\bsulkus\w* .*belirgin/, when: isBrain, what: 'hacimde azalma yazıyor', full: () => 'Beyninin hacminde azalma yazıyor', short: 'Hacim azalması', meaning: 'Beyin yaşla birlikte biraz küçülür ve kıvrımların arası açılır. Önemli olan bunun yaşına göre beklenenden fazla olup olmadığıdır.', ask: ['Bu azalma yaşıma göre beklenen düzeyde mi?', 'Unutkanlık için bir değerlendirme gerekiyor mu?'] },
  { id: 'chiari', re: /\bchiari|\btonsil\w* .*(ektopi|asagi|sark)/, what: 'alt ucun biraz aşağıda durduğu yazıyor', full: () => 'Beyinciğinin alt ucunun biraz aşağıda durduğu yazıyor', short: 'Beyincik ucu', meaning: 'Beyinciğin alt ucu, kafatasının altındaki açıklıktan biraz aşağı uzanmış. Çoğu kişide rastlantıyla görülür; öksürünce artan ense ağrısı ya da uyuşma varsa önem kazanır.' },
  { id: 'bos-sella', re: /\bempty sella|\bbos sella|\bsella .*bos/, what: 'yatağının kısmen sıvıyla dolu olduğu yazıyor', full: () => 'Hipofiz bezinin yassılaşmış göründüğü yazıyor', short: 'Hipofiz yatağı', meaning: 'Hipofizin oturduğu küçük çukur sıvıyla dolmuş ve bez yassılaşmış görünüyor. Çoğu kişide rastlantıyla bulunur; bazen hormonlara bakılması istenir.', ask: ['Hormonlarıma bakılması gerekiyor mu?'] },
  { id: 'nodul', re: /\b(mikro)?nodul(?!er degil)/, when: (c) => !/\bschmorl/.test(c.norm), focal: true, what: 'küçük bir yuvarlak alan (nodül) yazıyor', short: 'Nodül', meaning: 'Nodül, sınırlı ve yuvarlakça küçük bir doku alanıdır. Çoğu zararsızdır. Boyutu, kenarları ve zamanla büyüyüp büyümediği önemlidir; bu yüzden bazen yalnızca belli aralıklarla yeniden bakılır.', ask: ['Takip gerekiyor mu, ne zaman ve hangi yöntemle?', 'Eski çekimlerimle karşılaştırılabilir mi?', 'Bu görünüm iyi huylu olanlara benziyor mu?'] },
  { id: 'kist', re: /\bkist/, focal: true, what: 'içi sıvı dolu bir kesecik (kist) yazıyor', short: 'Kist', meaning: 'Kist, içi çoğunlukla sıvı dolu bir keseciktir. Basit kistler çok sık görülür ve çoğu tedavi gerektirmez; büyükse ya da şikâyet yapıyorsa izlenir.', ask: ['Bu basit bir kist mi?', 'Takip gerekiyor mu, ne zaman?'] },
  { id: 'polip', re: /\bpolip/, focal: true, what: 'iç yüzeyden kabaran küçük bir çıkıntı (polip) yazıyor', short: 'Polip', meaning: 'Polip, organın iç yüzeyinde kabaran küçük bir dokudur; çoğu iyi huyludur. Yerine ve büyüklüğüne göre izlenir ya da alınır.', ask: ['İzlenecek mi, alınacak mı?', 'Kontrol ne zaman yapılmalı?'] },
  { id: 'tas', re: /\btas(i|lar|lari)?\b|\bkalkul|litiazis/, focal: true, what: 'taş yazıyor', short: 'Taş', meaning: 'Sıvıda eriyen maddeler zamanla sertleşip taş olabilir. Küçük taşlar şikâyet vermeyebilir ya da kendiliğinden düşebilir; yolu tıkarsa şiddetli ağrı yapar.', ask: ['Taş kendiliğinden düşebilir mi, tedavi gerekiyor mu?', 'Yeni taş oluşmaması için ne yapmalıyım?'] },
  { id: 'bobrek-genisleme', re: /\bhidro(ureteron)?nefroz|\bhidroureter|\bpelvikali(ektazi|yektazi)|\bektazi/, when: (c) => c.structure === 'urinary-tract' || c.structure === 'kidneys', level: 'soon', what: 'idrarın biriktiği bölümde genişleme yazıyor', short: 'İdrar birikmesi', meaning: 'İdrar aşağı rahat akamayınca böbreğin içindeki toplama bölümü genişler. En sık nedeni taştır. Hafifse izlenebilir; ateşle birlikteyse beklenmez.', ask: ['Akışı ne engelliyor?', 'Böbrek kan testlerime bakılmalı mı?'] },
  { id: 'fitik', re: /\bherni|\bekstruzyon|\bsekestre|\bfitik/, when: (c) => c.spine, what: 'disk fıtığı yazıyor', short: 'Disk fıtığı', meaning: 'Omurların arasında yastık görevi gören diskler vardır. Fıtıkta diskin içindeki yumuşak kısım dışarı taşar. Sinire değiyorsa kola ya da bacağa vuran ağrı yapabilir. Çoğu kişi ameliyatsız düzelir.', ask: ['Sinire baskı var mı, ağrımı bu açıklıyor mu?', 'Fizik tedavi ya da egzersiz önerir misiniz?', 'Hangi hareketlerden kaçınmalıyım?'] },
  { id: 'karin-fitigi', re: /\bherni|\bfitik/, what: 'fıtık yazıyor', short: 'Fıtık', meaning: 'Karın duvarındaki zayıf bir yerden içerideki doku dışarı doğru çıkmış. Çoğu acil değildir; ani şiddetli ağrı ve içeri itilemeyen sert şişlik olursa beklenmez.' },
  { id: 'disk-tasma', re: /\bprotruzyon|\bbulging|\bbombe/, what: 'disklerde taşma yazıyor', short: 'Disk taşması', meaning: 'Omurların arasındaki yastıkçık (disk) biraz dışarı taşmış. Yaşla birlikte çok sık görülür; hiç ağrısı olmayan insanlarda da bulunur. Önemli olan ağrının buna uyup uymadığıdır.', ask: ['Ağrımı bu mu yapıyor, sinire değiyor mu?', 'Egzersiz ya da fizik tedavi önerir misiniz?'] },
  { id: 'omur-kayma', re: /\blistezis|\bspondilolist|\bkaymistir|\bkayma/, when: (c) => c.spine, what: 'bir omurun biraz kaydığı yazıyor', full: (loc) => (/omurunda$/.test(loc) ? `${loc.replace(/omurunda$/, 'omurunun')} biraz kaydığı yazıyor` : `${loc} bir omurun biraz kaydığı yazıyor`), short: 'Omur kayması', meaning: 'Bir omur, altındakinin üzerinde biraz öne ya da arkaya kaymış. Az kaymalar çoğunlukla egzersizle izlenir.' },
  { id: 'darlik', re: /\bstenoz|\bdarlik|\bdaral/, what: 'bir daralma yazıyor', short: 'Daralma', meaning: 'Bir kanal ya da damar olması gerekenden dar. Ne kadar dar olduğu ve şikâyet yapıp yapmadığı önemlidir.', ask: ['Daralma ne düzeyde, tedavi gerekiyor mu?', 'Hangi belirtide hemen gelmeliyim?'] },
  { id: 'menisk', re: /\bmenisk/, what: 'yıpranma ya da yırtık yazıyor', short: 'Menisküs', meaning: 'Menisküs, dizde uyluk ve kaval kemiği arasındaki yastıkçıktır. Raporda “grade 1–2” yıpranmayı, “grade 3” yırtığı anlatır. Dizin kilitleniyor ya da takılıyorsa bunu mutlaka söyle.', ask: ['Bu yıpranma mı, yırtık mı?', 'Fizik tedavi yeterli mi, ameliyat gerekiyor mu?', 'Spor yapabilir miyim?'] },
  { id: 'bag-yirtik', re: /\b(yirtik|kopma|ruptur|sprain|gerilme)/, what: 'bir yırtık ya da zorlanma yazıyor', short: 'Yırtık', meaning: 'Kemikleri ve kasları tutan güçlü bantlar zorlanınca lifleri kopabilir. Kısmi yırtıklar çoğu kez dinlenme ve egzersizle iyileşir; tam kopmada cerrahi konuşulabilir.', ask: ['Yırtık kısmi mi, tam mı?', 'Hangi hareketleri yapabilirim?', 'Fizik tedavi mi, ameliyat mı?'] },
  { id: 'kikirdak', re: /\bkondromalazi|\bkondral|\bosteokondral/, what: 'kıkırdakta yumuşama ya da yıpranma yazıyor', full: (loc) => (/kıkırdakta$/.test(loc) ? `${loc} yumuşama ya da yıpranma yazıyor` : `${loc} kıkırdak yıpranması yazıyor`), short: 'Kıkırdak', meaning: 'Kıkırdak, kemiklerin birbirine sürtünmesini önleyen kaygan tabakadır. Yıprandığında merdiven inerken ya da çömelirken ağrı olabilir.' },
  { id: 'tendon', re: /\btendin|\bbursit/, what: 'zorlanma ya da tahriş yazıyor', short: 'Tendon', meaning: 'Tendon, kası kemiğe bağlayan bağdır. Çok kullanılınca ya da zorlanınca tahriş olur; çoğunlukla dinlenme ve egzersizle düzelir.' },
  { id: 'kemik-odem', re: /\bili[kg]\w* odem|\bkontuzyon/, what: 'ezilme ya da su toplaması (ödem) yazıyor', short: 'Kemik ödemi', meaning: 'Kemiğin iç kısmı darbe ya da aşırı yük sonrası su toplayabilir. Haftalar içinde yavaşça iyileşir; bu sürede yükü azaltmak gerekebilir.' },
  { id: 'yipranma', re: /\bdejenera|\bspondiloz|\bartroz|\bosteoartrit|\bosteofit|\bsinyal kaybi|\byukseklik (azalma|kaybi)|\bschmorl/, what: 'yıpranma yazıyor', short: 'Yıpranma', meaning: 'Eklemler ve diskler yaşla ve kullanımla yıpranır; saçın ağarması gibi çoğu insanda görülür. Görüntüdeki yıpranma ile ağrının derecesi her zaman aynı olmaz.', ask: ['Ağrımı bu açıklıyor mu?', 'Hangi egzersizler iyi gelir?'] },
  { id: 'egrilik', re: /\bduzles|\bskolyoz|\bkifoz|\blordoz/, when: (c) => c.spine, what: 'doğal eğriliğin değiştiği yazıyor', full: (loc) => `${loc} omurganın doğal eğriliğinin değiştiği yazıyor`, short: 'Omurga eğriliği', meaning: 'Omurga yandan bakınca hafif S biçimindedir. Kas gerginliği, duruş ya da çekim sırasındaki yatış bu eğriliği düz gösterebilir. Tek başına bir hastalık değildir.' },
  { id: 'eklem-sivi', re: /\befuzyon|\bmayi|\bsivi/, when: (c) => c.structure === 'knee' || c.structure === 'bones' || c.structure === 'joints', what: 'eklemde sıvı artışı yazıyor', short: 'Eklem sıvısı', meaning: 'Eklemin içinde her zaman biraz sıvı vardır. Zorlanma, yıpranma ya da iltihap olunca artar ve şişlik yapar.' },
  { id: 'akciger-sivi', re: /\befuzyon|\bplevral .*(sivi|mayi)/, when: (c) => c.structure === 'lungs', level: 'soon', what: 'çevresinde sıvı toplandığı yazıyor', full: (_, side) => capital(`${side.toLocaleLowerCase('tr')}akciğerinin çevresinde sıvı toplandığı yazıyor`), short: 'Akciğer zarında sıvı', meaning: 'Akciğeri saran iki zarın arasında sıvı birikmiş. Enfeksiyon, kalp, böbrek ve başka nedenler olabilir. Nefes darlığın varsa bekleme.', ask: ['Sıvının nedeni ne olabilir?', 'Boşaltılması ya da incelenmesi gerekiyor mu?'] },
  { id: 'kalp-sivi', re: /\befuzyon|\bperikard\w* .*sivi/, when: (c) => c.structure === 'heart', level: 'soon', what: 'zarında sıvı toplandığı yazıyor', full: () => 'Kalbinin zarında sıvı toplandığı yazıyor', short: 'Kalp zarında sıvı', meaning: 'Kalbi saran zarın içinde sıvı artmış. Az miktar çoğunlukla izlenir; nefes darlığı ve çarpıntı varsa beklenmez.' },
  { id: 'serbest-sivi', re: /\bserbest sivi|\bassit|\bbatin\w* .*sivi/, what: 'organların arasında sıvı yazıyor', short: 'Serbest sıvı', meaning: 'Organların arasında sıvı birikmiş. Kadınlarda yumurtlama döneminde az miktar normal olabilir; çoksa nedeni araştırılır.' },
  { id: 'buzlu-cam', re: /\bbuzlu|\bopasite/, what: 'hafif bulanık alanlar yazıyor', short: 'Bulanık alan', meaning: '“Buzlu cam”, akciğerin o bölümünün filmde buğulu cam gibi görünmesidir. Virüs enfeksiyonları, iltihap ve başka nedenler yapabilir.', ask: ['Bu bir enfeksiyon mu?', 'Ne zaman yeniden çekilmeli?'] },
  { id: 'sonuk', re: /\batelektazi|\batelektatik/, what: 'tam açılmamış küçük bir alan yazıyor', short: 'Açılmamış alan', meaning: 'Akciğerin küçük bir bölümü o sırada tam havalanmamış. Derin nefes almamak, uzun süre yatmak ya da eski bir iltihap yapabilir; ince çizgi biçiminde olanlar çok sıktır.' },
  { id: 'amfizem', re: /\bamfizem|\bbulla/, what: 'hava keseciklerinde genişleme (amfizem) yazıyor', full: (loc) => `${loc}ki hava keseciklerinin genişlediği (amfizem) yazıyor`, short: 'Amfizem', meaning: 'Akciğerdeki minik hava kesecikleri birleşip genişlemiş ve esnekliğini yitirmiş. En sık nedeni sigaradır; bırakmak ilerlemeyi yavaşlatır.', ask: ['Solunum testi yaptırmalı mıyım?', 'Sigarayı bırakmak için nereden destek alabilirim?'] },
  { id: 'bronsektazi', re: /\bbronsi?ektazi/, what: 'hava yollarında genişleme yazıyor', full: (loc) => `${loc}ki hava yollarının genişlediği yazıyor`, short: 'Hava yolu genişlemesi', meaning: 'Hava taşıyan borucuklar kalıcı olarak genişlemiş; balgam kolay birikir ve enfeksiyon sıklaşabilir.' },
  { id: 'lenf', re: /\blenf|\blap\b/, focal: true, what: 'belirginleşen bir lenf bezi yazıyor', short: 'Lenf bezi', meaning: 'Lenf bezleri bağışıklık sisteminin küçük istasyonlarıdır; enfeksiyonda büyürler. Çoğu kendiliğinden küçülür. Büyük, sert ya da küçülmeyen bezler araştırılır.', ask: ['Boyutu ve şekli önemli mi?', 'Yeniden bakılması gerekiyor mu, ne zaman?'] },
  { id: 'yaglanma', re: /steatoz|\byaglanma|\bekojenite\w* .*art/, when: (c) => c.structure === 'liver', what: 'yağlanma yazıyor', short: 'Yağlanma', meaning: 'Karaciğer hücrelerinde yağ birikmiş. Çok sık görülür; kilo, şeker, alkol ve hareketsizlik artırır. Erken dönemde kilo vermek ve hareketle geri dönebilir.', ask: ['Yağlanmam ne düzeyde, karaciğer testlerime bakılmalı mı?', 'Ne kadar kilo vermem iyi olur?', 'Şeker ve kolesterolüme bakılmalı mı?'] },
  { id: 'plak', re: /\bplak|\bateros|\baterom/, what: 'damar duvarında birikinti (plak) yazıyor', full: (loc) => (/damar/.test(loc) ? `${loc} birikinti (plak) yazıyor` : `${loc} damar duvarında birikinti (plak) yazıyor`), short: 'Damar plağı', meaning: 'Yıllar içinde damar duvarında yağ ve kireç birikir. Raporda ne kadar daralttığı da yazabilir. Tansiyon, kolesterol, şeker ve sigara bunu hızlandırır.', ask: ['Damarım ne kadar daralmış?', 'Kolesterol ilacı ya da başka bir tedavi gerekiyor mu?'] },
  { id: 'kirec', re: /\bkalsifik|\bkirec/, what: 'kireçlenme yazıyor', short: 'Kireçlenme', meaning: 'Dokuda kalsiyum birikmiş. Eski bir iltihap, yaş ya da damar sertliği yapabilir; çoğu zararsızdır.' },
  { id: 'hemanjiom', re: /\bhemanjiom/, focal: true, what: 'damar yumağı (hemanjiom) yazıyor', short: 'Hemanjiom', meaning: 'Hemanjiom, küçük damarların bir araya gelmesiyle oluşan iyi huylu bir yapıdır. Çok sık görülür ve çoğunlukla hiçbir şey yapmak gerekmez.' },
  { id: 'miyom', re: /\bmi?yom/, focal: true, what: 'miyom yazıyor', short: 'Miyom', meaning: 'Miyom, rahim kasından gelişen iyi huylu bir yumrudur ve çok sık görülür. Kanama, ağrı ya da gebelik planı varsa tedavi konuşulur.', ask: ['Miyomun yeri ve boyutu tedavi gerektiriyor mu?', 'Kansızlığıma bakılmalı mı?'] },
  { id: 'adenom', re: /adenom/, focal: true, what: 'çoğunlukla iyi huylu bir büyüme (adenom) yazıyor', short: 'Adenom', meaning: 'Adenom, bez dokusundan gelişen, çoğunlukla iyi huylu küçük bir büyümedir. Bazıları fazla hormon yapabildiği için kan testi istenebilir.', ask: ['Hormon testleri gerekiyor mu?', 'Kontrol çekimi ne zaman?'] },
  { id: 'divertikul', re: /\bdivertikul/, what: 'duvarında küçük cepler (divertikül) yazıyor', full: () => 'Kalın bağırsağının duvarında küçük cepler (divertikül) yazıyor', short: 'Divertikül', meaning: 'Bağırsak duvarında dışa doğru küçük cepler oluşmuş. Yaşla birlikte sıktır; lifli beslenme ve su yardımcı olur. Ateş ve sol alt karın ağrısı olursa iltihaplanmış olabilir.' },
  { id: 'mide-iltihap', re: /\bgastrit|\bozofajit|\bduodenit|\berozyon|\bhiperemi|\bulser|\bkolit/, what: 'iç yüzey tahrişi ya da iltihabı yazıyor', short: 'Tahriş', meaning: 'İç yüzeyi örten tabaka kızarmış ya da yüzeysel olarak aşınmış. Bir mide mikrobu, ağrı kesiciler, alkol ve asit yapabilir. Parça alındıysa patoloji sonucunu mutlaka öğren.', ask: ['Mide mikrobuna (H. pylori) bakıldı mı?', 'Kullandığım ağrı kesiciler bunu yapmış olabilir mi?'] },
  { id: 'kapak', re: /\byetmezlik|\bregurj|\bprolaps|\bkacak/, when: (c) => c.structure === 'heart', what: 'kapakta geri kaçak yazıyor', full: (loc) => (/kapağında$/.test(loc) ? `${loc} geri kaçak yazıyor` : `${loc} kapak kaçağı yazıyor`), short: 'Kapak kaçağı', meaning: 'Kalp kapağı tam kapanmayınca kanın bir kısmı geri kaçar. Hafif kaçaklar çok sıktır ve çoğunlukla yalnızca izlenir.', ask: ['Kaçak hafif mi, orta mı, ileri mi?', 'Ne sıklıkla yeniden bakılmalı?'] },
  { id: 'pompa', re: /\bejeksiyon .*(azal|dusuk)|\bduvar hareket\w* .*(bozuk|kusur|hipokinez)|\bhipokinez|\bakinez/, level: 'soon', what: 'kasılma gücünde azalma yazıyor', full: () => 'Kalbinin kasılma gücünün azaldığı yazıyor', short: 'Kalbin gücü', meaning: 'Kalp her atışta içindeki kanın bir bölümünü pompalar. Bu oran beklenenden az. Tedavi edilebilen birçok nedeni vardır; kardiyolojiyle yakında görüş.' },
  { id: 'kalinlasma-kalp', re: /\bhipertrofi|\bduvar\w* .*(art|kalin)/, when: (c) => c.structure === 'heart', what: 'kas duvarında kalınlaşma yazıyor', full: () => 'Kalbinin kas duvarının kalınlaştığı yazıyor', short: 'Kalp duvarı', meaning: 'Kalp, yıllarca yüksek tansiyona karşı çalışınca kas gibi kalınlaşır. Tansiyonun ölçülmesi ve düzenlenmesi önemlidir.' },
  { id: 'kemik-erime', re: /\bosteopeni|\bosteoporoz/, what: 'yoğunluğun azaldığı yazıyor', full: () => 'Kemiklerinin yoğunluğunun azaldığı yazıyor', short: 'Kemik yoğunluğu', meaning: 'Kemik eskisi kadar sıkı değil. D vitamini, kalsiyum, yürüyüş ve bazen ilaç, kırık riskini azaltır.', ask: ['Kırık riskim ne, ilaç gerekiyor mu?', 'D vitaminime bakılmalı mı?'] },
  { id: 'sinus', re: /\bmukozal kalin|\bsinuzit|\bretansiyon/, what: 'iç zar kalınlaşması yazıyor', short: 'Sinüs', meaning: 'Sinüsler yüz kemiklerinin içindeki hava boşluklarıdır. Nezle, alerji ya da sinüzitte iç zarları kalınlaşır. Çoğu geçicidir.' },
  { id: 'burun-egri', re: /\bdevi(ye|asyon)/, what: 'burun bölmesinin eğri olduğu yazıyor', full: () => 'Burun bölmenin eğri olduğu yazıyor', short: 'Burun bölmesi', meaning: 'Burnu ikiye ayıran bölme çoğu insanda biraz eğridir. Nefes almayı zorlaştırıyorsa kulak burun boğaz hekimiyle konuşulur.' },
  { id: 'tiroidit', re: /\btiroidit|\bheterojen/, when: (c) => c.structure === 'thyroid', what: 'dokunun düzensiz göründüğü yazıyor', full: () => 'Tiroid dokunun düzensiz göründüğü yazıyor', short: 'Tiroid dokusu', meaning: 'Bağışıklık sistemi tiroidi uzun süre etkileyince doku düzensiz görünür. Bezin çalışması kan testiyle (TSH) anlaşılır.', ask: ['TSH ve antikor testlerime bakılmalı mı?'] },
  { id: 'rads0', re: /\b(bi|ti|pi|li|o)[ -]?rads ?(kategori ?)?0/, what: 'ek çekim istendiği yazıyor', short: 'Ek çekim', meaning: 'Eldeki görüntü tek başına yeterli olmamış ve radyolog başka bir çekim istemiş. Bu, kötü bir şey görüldüğü anlamına gelmez; ama ek çekimi geciktirme.', level: 'soon', ask: ['Hangi ek çekim gerekiyor, nereden randevu almalıyım?'] },
  { id: 'rads3', re: /\b(bi|ti|pi|li|o)[ -]?rads/, focal: true, what: 'izlenmesi önerilen bir alan yazıyor', short: 'İzlem', meaning: 'Radyologlar bulguları ortak bir ölçekle numaralandırır. Ortadaki numaralar çoğunlukla iyi huylu görünen ama yeniden bakılması istenen alanları anlatır.', ask: ['Bu kategori benim için hangi adımı gerektiriyor?', 'Kontrol ne zaman?'] },
  { id: 'genisleme', re: /\bgenis|\bdilat|\bektazi/, what: 'normalden geniş bir bölüm yazıyor', short: 'Genişleme', meaning: 'Bir boşluk, kanal ya da damar beklenenden geniş ölçülmüş. Nedeni yaşa bağlı da olabilir, akışın bir yerde yavaşlaması da.', ask: ['Genişlemenin nedeni ne olabilir?', 'Yeniden ölçülmesi gerekiyor mu?'] },
  { id: 'buyume', re: /megali|\bbuyumus|\bboyut\w* .*art|\bvolum\w* .*art|\bartmis|\bhiperplazi/, what: 'beklenenden büyük ölçüldüğü yazıyor', full: (_, side, name) => `${side}${side ? name.toLocaleLowerCase('tr') : name}: beklenenden büyük ölçülmüş`, short: 'Büyüklük', meaning: 'Organın ölçüsü genel aralığın üstünde. Boy ve kilo da ölçüyü etkiler. Nedenini anlamak için çoğunlukla kan testleriyle birlikte bakılır.', ask: ['Büyüklüğün nedeni ne olabilir?', 'Hangi kan testleri gerekiyor?'] },
  { id: 'kuculme', re: /\bkuculmus|\bazalmis|\batrofi/, what: 'beklenenden küçük ya da az olduğu yazıyor', full: (_, side, name) => `${side}${side ? name.toLocaleLowerCase('tr') : name}: beklenenden küçük ya da az yazıyor`, short: 'Küçülme', meaning: `Rapor bir ölçünün ya da dokunun beklenenden az olduğunu söylüyor. ${NOT_ALONE}` },
  { id: 'kontrast', re: /\bkontrast\w* (tutul|tutan)|\bhipermetabolik/, focal: true, what: 'ilacın daha çok toplandığı bir alan yazıyor', short: 'İlaç tutulumu', meaning: 'Çekimde damardan verilen ilaç kanlanması fazla olan yerde birikir. İltihap, iyileşen doku ya da başka nedenler yapabilir; yerine göre yorumlanır.' },
  { id: 'lezyon', re: /\blezyon|\bodak|\bodag|\balan/, focal: true, what: 'çevresinden farklı görünen bir alan yazıyor', short: 'Farklı alan', meaning: '“Lezyon” ya da “odak” yalnızca “çevresinden farklı görünen yer” demektir; iyi ya da kötü olduğunu söylemez. Ne olduğunu görünümü, yeri ve gerekirse ek çekim belirler.', ask: ['Bu alan ne olabilir?', 'Ek çekim ya da kontrol gerekiyor mu, ne zaman?'] },
  { id: 'iltihap', re: /\binflamasyon|it\b(?= ile uyumlu)/, what: 'iltihaplanma yazıyor', short: 'İltihap', meaning: `Doku tahriş olmuş ya da mikropla savaşıyor görünüyor. ${NOT_ALONE}` },
  { id: 'odem', re: /\bodem/, what: 'su toplaması (ödem) yazıyor', short: 'Ödem', meaning: 'Dokuda normalden fazla su birikmiş. Darbe, iltihap ya da dolaşım sorunu yapabilir.' },
];
const OTHER: Theme = { id: 'diger', re: /./, what: 'dikkat çeken bir ifade yazıyor', short: 'Dikkat çeken ifade', meaning: `Uygulama bu cümlenin sade karşılığını bilmiyor, o yüzden tahmin etmiyor. ${NOT_ALONE}` };
const GENERAL_ASK = ['Bu bulgu şikâyetlerimle ilgili mi?', 'Kontrol çekimi gerekiyor mu, gerekiyorsa ne zaman?', 'Eski çekimlerimle karşılaştırıldı mı?'];

/** Yapıya göre "beklemeden başvur" belirtileri. */
const SIGNS: Array<[RegExp, string]> = [
  [/^(brain|pituitary|eyes|carotid-arteries)/, 'Yüzde kayma, kolda ya da bacakta güçsüzlük, konuşma bozukluğu, ani çok şiddetli baş ağrısı, nöbet ya da görme kaybı olursa'],
  [/^spine/, 'İdrarını ya da dışkını tutamazsan, kasıklarında uyuşma ya da kolunda, bacağında ilerleyen güç kaybı olursa'],
  [/^(lungs|heart|aorta|veins|coronary|bolge-toraks)/, 'Ani nefes darlığı, göğüs ya da sırt ağrısı, kanlı balgam veya bayılma olursa'],
  [/^(kidneys|urinary|prostate|testes)/, 'Ateş ve titreme, dayanılmaz yan ağrısı ya da hiç idrar yapamama olursa'],
  [/^(liver|gallbladder|pancreas|spleen|stomach|esophagus|small|large|adrenals|bolge-batin)/, 'Şiddetli karın ağrısı, ateş, gözlerde sararma, kanlı kusma ya da siyah dışkı olursa'],
  [/^(uterus|ovaries|fallopian|bolge-pelvis)/, 'Ani şiddetli kasık ağrısı, bayılma ya da çok fazla kanama olursa'],
  [/^(bones|knee|joints)/, 'Uzvunda uyuşma, soğuma, renk değişikliği, ateşle birlikte şişlik ya da üstüne hiç basamama olursa'],
  [/^(airways|thyroid|ear|lymph)/, 'Nefes almakta ya da yutmakta zorlanma, yüksek ateş veya hızla büyüyen şişlik olursa'],
];
const DEFAULT_SIGNS = 'Şikâyetlerin birden artarsa, yüksek ateş, nefes darlığı ya da bayılma olursa';

/** Organın ne işe yaradığı: bir iki kısa cümle. */
const PLACE: Record<string, string> = {
  brain: 'Beyin düşünmeni, hareket etmeni ve hissetmeni yönetir. Her bölümü başka bir işten sorumludur.',
  pituitary: 'Hipofiz, beynin altında duran nohut büyüklüğünde bir bezdir. Diğer hormon bezlerine ne zaman çalışacaklarını söyler.',
  eyes: 'Göz ışığı toplar, arkasındaki sinir görüntüyü beyne taşır.',
  ear: 'Kulak sesleri toplar; iç kısmı dengeni de sağlar.',
  airways: 'Aldığın hava burundan ve sinüslerin yanından geçip nefes borusuyla akciğerlere iner.',
  thyroid: 'Tiroid boynunun önünde, kelebek biçiminde bir bezdir. Vücudunun çalışma hızını ayarlar.',
  'carotid-arteries': 'Boynun iki yanındaki bu damarlar beyne kan taşır.',
  lungs: 'Akciğerlerin havadaki oksijeni kana geçirir, karbondioksiti dışarı atar.',
  heart: 'Kalp, kanı durmadan bütün vücuda pompalayan bir kastır.',
  'coronary-arteries': 'Koroner damarlar kalp kasının kendisini besler; kalbin çevresini ince dallarla sarar.',
  aorta: 'Aort, kalpten çıkan en kalın damardır; bütün vücuda giden kan önce buradan geçer.',
  liver: 'Karaciğer karnının sağ üstündedir. Kanı süzer, yediklerini işler, safra yapar.',
  gallbladder: 'Safra kesesi karaciğerin altında duran küçük bir torbadır. Yağları sindiren safrayı saklar.',
  pancreas: 'Pankreas midenin arkasındadır. Hem sindirim sıvısı hem de şekeri ayarlayan insülini yapar.',
  spleen: 'Dalak karnının sol üstündedir. Eskiyen kan hücrelerini ayıklar ve mikroplarla savaşmaya yardım eder.',
  adrenals: 'Böbreküstü bezleri strese, tansiyona ve tuz dengesine göre hormon yapar.',
  kidneys: 'Böbrekler belinin iki yanındadır. Kanı süzer, fazlasını idrar yapar.',
  'urinary-tract': 'İdrar böbreklerde yapılır, ince kanallarla idrar torbasına iner.',
  esophagus: 'Yemek borusu, yuttuğunu mideye indiren kaslı bir borudur.',
  stomach: 'Mide yediklerini asitle parçalar ve bağırsağa azar azar gönderir.',
  'small-intestine': 'İnce bağırsak besinlerin çoğunu kana geçirir.',
  'large-intestine': 'Kalın bağırsak suyu geri alır ve kalanı dışkıya dönüştürür.',
  uterus: 'Rahim, bebeğin büyüdüğü kaslı organdır; her ay iç tabakasını yeniler.',
  ovaries: 'Yumurtalıklar yumurta ve kadınlık hormonlarını yapar.',
  'fallopian-tubes': 'Tüpler yumurtayı yumurtalıktan rahme taşır.',
  prostate: 'Prostat idrar torbasının altında, ceviz büyüklüğünde bir bezdir; meninin bir bölümünü yapar.',
  testes: 'Testisler sperm ve erkeklik hormonu yapar.',
  breasts: 'Meme, süt yapan bezlerden, kanallardan ve yağ dokusundan oluşur.',
  'lymph-node': 'Lenf bezleri vücudun her yerinde bulunan, mikropları yakalayan küçük süzgeçlerdir.',
  knee: 'Diz, uyluk ve kaval kemiğini bağlayan en büyük eklemdir. Bağlar onu sabit tutar, menisküsler yükü yayar.',
  bones: 'Kemikler vücudunu taşır, eklemler hareket ettirir, kaslar ve bağlar onları bir arada tutar.',
  spine: 'Omurga üst üste dizilmiş omurlardan oluşur; aralarında yastık gibi diskler, ortasında da sinirler vardır.',
  'spinal-cord': 'Omurilik, beyin ile vücut arasındaki ana sinir hattıdır.',
};

/* ------------------------------------------------------------------ konuları kurma */

const LEVEL_RANK: Record<StoryLevel, number> = { urgent: 2, soon: 1, talk: 0 };
const flagged = (f: ImagingFinding) => f.status === 'abnormal' || f.status === 'uncertain';

/** "12 × 8 mm", "3 cm" → en büyük ölçü (mm). */
export function sizeInMm(size: string | undefined): number | undefined {
  if (!size) return undefined;
  const nums = [...size.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.')));
  const mm = Math.max(...nums) * (/cm/.test(size) ? 10 : 1);
  return Number.isFinite(mm) && mm > 0 ? mm : undefined;
}

const OBJECTS: Array<[number, string]> = [
  [2, 'toplu iğne başı'],
  [4, 'susam tanesi'],
  [6.5, 'mercimek tanesi'],
  [9, 'bezelye tanesi'],
  [13, 'nohut'],
  [18, 'fındık'],
  [26, 'zeytin'],
  [42, 'ceviz'],
  [56, 'yumurta'],
  [72, 'mandalina'],
  [95, 'elma'],
];
/** Ölçünün günlük karşılığı ("mercimek tanesi"); çok büyükse verilmez. */
export const sizeLike = (mm: number): string | undefined => OBJECTS.find(([max]) => mm <= max)?.[1];

const themesFor = (f: ImagingFinding, spot: Spot): Theme[] => {
  const norm = affirmedText(f.text);
  const c: Ctx = { structure: spot.structure ?? f.structure, spine: spot.key.startsWith('spine') || (f.structure === 'bones' && f.part === 'spine') || f.structure === 'spinal-cord', norm };
  const hits = THEMES.filter((t) => t.re.test(norm) && (!t.when || t.when(c)));
  return hits.length ? hits : [OTHER];
};
/** Bir cümlede ana konunun yanında anlatılmaya değmeyen genel konular. */
const VAGUE = new Set(['lezyon', 'buyume', 'kuculme', 'genisleme', 'odem', 'iltihap', 'kontrast', 'rads3', 'diger', 'iz', 'inme-izi', 'beyaz-odak', 'kanama', 'emboli', 'karin-fitigi']);

export function imagingTopics(study: Pick<ImagingStudy, 'findings' | 'abnormal' | 'region'>): ImagingTopic[] {
  const groups = new Map<string, { theme: Theme; spot: Spot; spots: Spot[]; findings: ImagingFinding[]; also: Theme[] }>();
  for (const f of study.findings) {
    if (!flagged(f)) continue;
    // "Klinik korelasyon önerilir" tek başına bir konu değildir
    if (f.recommendation && !f.where && !f.terms.some((t) => t.key !== 'klinik-korelasyon')) continue;
    const spot = spotOf(f, study.region);
    const [theme, ...rest] = themesFor(f, spot) as [Theme, ...Theme[]];
    const id = `${spot.key}-${theme.id}`.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
    const g = groups.get(id) ?? { theme, spot, spots: [], findings: [], also: [] };
    // "Sonuç" bölümü çoğunlukla "Bulgular"ı yineler: ayrıntılı olan cümle başta kalır
    g.findings.push(f);
    g.spots.push(spot);
    for (const t of rest) if (!VAGUE.has(t.id) && !g.also.includes(t) && t.short !== theme.short) g.also.push(t);
    groups.set(id, g);
  }
  // Yeri yazmayan sonuç cümlesi ("Milimetrik nodül."), aynı konunun yeri belli olanına katılır
  for (const [id, g] of groups) {
    if (g.findings.some((f) => f.located === 'text' || f.level)) continue;
    const twin = [...groups].find(([k, o]) => k !== id && o.theme === g.theme && o.findings.some((f) => f.located === 'text' || f.level));
    if (!twin) continue;
    twin[1].findings.push(...g.findings);
    groups.delete(id);
  }

  const used = new Set<MeasureResult>();
  // Ölçü, sayısının yazdığı cümlenin konusuna aittir; cümle bulunamazsa organın tek konusu varsa ona yazılır
  const owner = new Map<MeasureResult, string>();
  for (const m of study.abnormal) {
    const same = [...groups].filter(([, g]) => (g.spot.structure ?? '') === m.def.structure);
    const said = m.text ? normalizeText(m.text) : '';
    const hit = said ? same.find(([, g]) => g.findings.some((f) => normalizeText(f.text).includes(said))) : undefined;
    const id = hit?.[0] ?? (same.length === 1 ? same[0]![0] : undefined);
    if (id) owner.set(m, id);
  }
  const topics = [...groups].map(([id, g]): ImagingTopic => {
    const first = g.spots[0]!;
    const same = g.spots.every((s) => s.loc === first.loc);
    const levels = [...new Set(g.spots.flatMap((s) => s.view.levels ?? []))].filter((l, _, a) => l.length > 1 || a.every((x) => x.length === 1));
    const parts = [...new Set(g.spots.flatMap((s) => s.view.parts ?? []))];
    const sides = new Set(g.spots.map((s) => s.view.side));
    const structure = first.view.structure;
    const names = [...new Set(g.spots.flatMap((s) => s.view.names ?? []))];
    const loc = same || (g.spots.length > 1 && g.spots.slice(1).every((s) => s.loc === s.base && s.base === first.base)) ? first.loc : first.base;
    const placeKey = first.key.startsWith('spine') ? 'spine' : first.key.startsWith('bones') && first.view.parts?.includes('spine') ? 'spine' : (structure ?? '');
    const measures = study.abnormal.filter((m) => owner.get(m) === id);
    measures.forEach((m) => used.add(m));
    const sized = g.theme.focal ? g.findings.map((f) => sizeInMm(f.size)).filter((x): x is number => x !== undefined) : [];
    const name = structure ? (first.key.startsWith('spine') ? 'Omurga' : (structureById.get(structure)?.nameTr ?? structure)) : 'Vücut';
    return {
      id,
      title: g.theme.full ? g.theme.full(loc, sides.size === 1 && first.view.side ? (first.view.side === 'left' ? 'Sol ' : 'Sağ ') : '', name) : `${loc} ${g.theme.what}`,
      short: g.theme.short,
      // Büyüyen ya da yeni çıkan sınırlı bir alan takip randevusunu öne aldırır
      level: g.theme.level ?? (g.theme.focal && g.findings.some((f) => f.temporal === 'increased' || f.temporal === 'new') ? 'soon' : 'talk'),
      uncertain: g.findings.every((f) => f.status === 'uncertain'),
      view: { ...(structure ? { structure } : {}), ...(parts.length ? { parts } : {}), ...(levels.length ? { levels } : {}), ...(names.length ? { names } : {}), ...(sides.size === 1 && first.view.side ? { side: first.view.side } : {}) },
      structureName: name,
      where: structure ? 'Raporundaki yer burası' : 'Raporunda tam yeri yazmıyor',
      place: first.place ?? PLACE[placeKey] ?? '',
      meaning: g.theme.meaning,
      also: g.also.slice(0, 2).map((t) => `${t.short}: ${t.meaning}`),
      ...(sized.length ? { sizeMm: Math.max(...sized) } : {}),
      ask: [...(g.theme.ask ?? []), ...GENERAL_ASK].slice(0, 3),
      urgentSigns: SIGNS.find(([re]) => re.test(first.key))?.[1] ?? DEFAULT_SIGNS,
      findings: g.findings,
      measures,
    };
  });
  // Rapordaki ölçü aralık dışında ama cümle bunu söylemiyorsa kendi konusu olur
  for (const m of study.abnormal) {
    if (used.has(m)) continue;
    const up = m.status === 'high';
    const s = structureById.get(m.def.structure);
    topics.push({
      id: `olcu-${m.def.key}`,
      title: `${m.def.short}: ölçüsü genel aralığın ${up ? 'üstünde' : 'altında'}`,
      short: m.def.short,
      level: 'talk',
      uncertain: false,
      view: s ? { structure: s.id } : {},
      structureName: s?.nameTr ?? m.def.short,
      where: 'Raporundaki yer burası',
      place: PLACE[m.def.structure] ?? m.def.what,
      meaning: (up ? m.def.high : m.def.low) ?? 'Genel aralık boya, yaşa ve cinsiyete göre değişir; tek bir ölçü tanı koydurmaz.',
      also: [],
      ask: [...m.def.askDoctor, ...GENERAL_ASK].slice(0, 3),
      urgentSigns: SIGNS.find(([re]) => re.test(m.def.structure))?.[1] ?? DEFAULT_SIGNS,
      findings: [],
      measures: study.abnormal.filter((x) => x.def.key === m.def.key),
    });
    study.abnormal.filter((x) => x.def.key === m.def.key).forEach((x) => used.add(x));
  }
  const sure = (t: ImagingTopic) => (t.uncertain ? 0 : 1);
  return topics.sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level] || sure(b) - sure(a) || b.findings.length - a.findings.length);
}

export interface ImagingStorySummary {
  headline: string;
  detail: string;
  normal: ImagingFinding[];
  /** Radyolog değerlendirememiş. */
  notAssessed: ImagingFinding[];
  /** Uygulama anlayamadı: normal sayılmaz. */
  unclear: ImagingFinding[];
  /** Yalnızca ölçü yazan cümleler ("Koledok çapı 4 mm."). */
  measured: ImagingFinding[];
  /** Parça (biyopsi) alınmış: patoloji sonucu ayrıca çıkar. */
  biopsy: boolean;
}

export function imagingSummary(findings: readonly ImagingFinding[], topics: readonly ImagingTopic[]): ImagingStorySummary {
  // Aynı cümle Bulgular ve Sonuç'ta aynen yinelenmişse bir kez sayılır
  const seen = new Set<string>();
  const once = findings.filter((f) => {
    const k = normalizeText(f.text);
    return !seen.has(k) && !!seen.add(k);
  });
  const normal = once.filter((f) => f.status === 'normal' && !f.unclear && (f.negated || !f.recommendation));
  const biopsyRe = /\bbiyopsi\w* al(indi|inmis)|\bornek\w* al(indi|inmis)/;
  const biopsy = once.some((f) => biopsyRe.test(normalizeText(f.text)));
  const open = once.filter((f) => f.unclear && !biopsyRe.test(normalizeText(f.text)));
  const measured = open.filter((f) => /\d\s*(mm|cm|cc|ml|%)|%\s*\d/i.test(f.text));
  const unclear = open.filter((f) => !measured.includes(f));
  const notAssessed = once.filter((f) => f.status === 'not-assessed');
  const n = topics.length;
  const top = topics[0];
  const headline = top?.level === 'urgent' ? 'Beklememesi gereken bir ifade var' : n ? `Konuşmaya değer ${n} konu var` : unclear.length || notAssessed.length ? 'Dikkat çeken bir ifade bulamadım' : 'Raporunda dikkat çeken bir şey yazmıyor';
  const bits = [
    normal.length ? `${normal.length} cümlede “olağan” ya da “görülmedi” yazıyor` : '',
    measured.length ? `${measured.length} cümlede yalnızca ölçü yazıyor` : '',
    notAssessed.length ? `${notAssessed.length} cümlede “değerlendirilemedi” yazıyor` : '',
    unclear.length ? `${unclear.length} cümleyi anlayamadım` : '',
  ].filter(Boolean);
  const detail = bits.length ? `${bits.join(', ')}.` : '';
  return { headline, detail: capital(detail), normal, notAssessed, unclear, measured, biopsy };
}
