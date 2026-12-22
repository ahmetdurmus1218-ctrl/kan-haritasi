/**
 * "Bana anlat": onaylanmış tahlil sonuçlarını, tıp bilmeyen birine anlatılacak en fazla birkaç konuya çevirir.
 *
 * - Yapay zekâ değildir: bütün cümleler burada yazılı, hangi testin hangi yönde saptığına göre seçilir.
 * - Teşhis koymaz, ilaç önermez; konu "ilgili organı" gösterir, hastalığın yerini değil.
 * - Sayılar yalnızca kişinin kayıtlı sonucundan gelir (`facts`); metinlerde başka ölçüm sayısı geçmez.
 * Metinler genel hasta bilgilendirme düzeyindedir; bir hekimin gözden geçirmesi önerilir.
 */
import { CONTENT, type Finding, type Interpretation, SEVERITY_WEIGHT, type Sex, structureById, testByKey } from '@kh/catalog';

export type StorySceneId = 'damar' | 'alveol' | 'nefron' | 'lobul' | 'adacik' | 'folikul' | 'ilik' | 'kan';
/** Hareketli sahne ve gösterilecek aşaması (`explore/inside/content.ts` sırası). */
export interface StoryScene {
  id: StorySceneId;
  stage: number;
}

export interface StoryTopic {
  id: string;
  /** Gündelik dille başlık, ör. "Karaciğer enzimlerin yüksek". */
  title: string;
  /** Kısa ad (menüler için), ör. "Karaciğer". */
  short: string;
  /** Gösterilecek yapı (3B) ve adı. */
  structure: string;
  structureName: string;
  /** 1. adımın başlığı, ör. "Burası karaciğerin". */
  where: string;
  /** 1. adım: bu yapı ne iş yapar. */
  place: string;
  /** 2. adım: bu sonuç ne anlama gelebilir. */
  meaning: string;
  /** Hareketli sahne (varsa). */
  scene?: StoryScene;
  /** 3. adım. */
  ask: string[];
  /** Beklemeden başvurulacak belirtiler. */
  urgentSigns: string;
  /** Raporda acil düzeyde bir değer var. */
  critical: boolean;
  /** Konudaki aralık dışı sonuçlar; en belirgini başta. */
  findings: Finding[];
}

type Dir = 'high' | 'low';
type Has = (dir: Dir, ...keys: string[]) => boolean;

interface Theme {
  id: string;
  short: string;
  /** 1. adımın başlığı. */
  where: string | ((h: Has) => string);
  structure: string | ((h: Has) => string);
  tests: readonly string[];
  title: (h: Has) => string;
  place: string | ((h: Has) => string);
  meaning: (h: Has) => string;
  scene?: StoryScene;
  ask: string[];
  urgent: string;
}

const SINGLE = 'Tek bir ölçüm kesin bir sonuç söylemez.';

/** Yalnız böbreküstü bezinin yaptığı hormonlar sapmışsa o bez, yoksa hepsini yöneten hipofiz gösterilir. */
const PITUITARY = ['prolactin', 'testosterone', 'estradiol', 'progesterone', 'fsh', 'lh'];
const adrenal = (h: Has) => !h('high', ...PITUITARY) && !h('low', ...PITUITARY);

const THEMES: readonly Theme[] = [
  {
    id: 'kan',
    where: 'Kanın kemiklerinin içinde yapılır',
    short: 'Kan',
    structure: 'bones',
    tests: ['hemoglobin', 'hematocrit', 'rbc', 'mcv', 'mch', 'mchc', 'rdw', 'rdw-sd', 'iron', 'ferritin', 'tibc', 'uibc', 'transferrin-saturation', 'b12', 'folate', 'methb'],
    title: (h) => {
      if (h('high', 'methb')) return 'Kanında oksijen taşıyamayan hemoglobin artmış';
      if (h('low', 'hemoglobin', 'hematocrit', 'rbc')) return 'Kan değerin düşük';
      if (h('low', 'ferritin', 'iron', 'transferrin-saturation')) return 'Demirin düşük görünüyor';
      if (h('low', 'b12', 'folate')) return h('low', 'b12') ? 'B12 vitaminin düşük' : 'Folat vitaminin düşük';
      if (h('high', 'hemoglobin', 'hematocrit', 'rbc')) return 'Kan değerin yüksek';
      if (h('high', 'ferritin', 'iron', 'transferrin-saturation')) return 'Demir değerin yüksek';
      return 'Alyuvarlarında küçük farklar var';
    },
    place: 'Kanındaki kırmızı hücreler oksijen taşır. Kemiklerinin içindeki ilikte yapılırlar; bunun için demir, B12 ve folat gerekir.',
    meaning: (h) => {
      if (h('high', 'methb')) return 'Hemoglobinin bir bölümü oksijen taşıyamayan biçime dönüşmüş. Bazı ilaçlar ve maddeler buna yol açabilir.';
      const low = h('low', 'hemoglobin', 'hematocrit', 'rbc');
      const iron = h('low', 'ferritin', 'iron', 'transferrin-saturation');
      const vit = h('low', 'b12', 'folate');
      const out: string[] = [];
      if (low) out.push('Oksijen taşıyan hücreler beklenenden az. Bu yüzden çabuk yorulma, solukluk ya da çarpıntı olabilir.');
      if (iron) out.push(low ? 'Demirin de düşük; ikisi birlikte sık görülür.' : 'Vücudunun kan yapmak için kullandığı demir azalmış olabilir.');
      if (vit) out.push('Kan yapımı ve sinirler için gereken vitamin de düşük görünüyor.');
      if (low && !iron && !vit) out.push('Nedenleri arasında demir ya da vitamin azlığı, kan kaybı ve uzun süren hastalıklar var.');
      if (!low && h('high', 'hemoglobin', 'hematocrit', 'rbc')) out.push('Oksijen taşıyan hücreler beklenenden fazla. Az su içmek, sigara ve yüksek yerde yaşamak bunu yapabilir.');
      if (!iron && h('high', 'ferritin', 'iron', 'transferrin-saturation')) out.push('Demir göstergeleri yüksek. İltihap, karaciğerin zorlanması ya da demir takviyesi bunu yapabilir.');
      if (!out.length) out.push('Alyuvarların büyüklüğü ya da içeriği beklenenden biraz farklı. Bu, çoğunlukla diğer kan değerleriyle birlikte anlam kazanır.');
      return out.join(' ');
    },
    scene: { id: 'kan', stage: 1 },
    ask: ['Bunun nedeni ne olabilir?', 'Demir, B12 ve folat testlerim tamam mı, eksik olan var mı?', 'Ne zaman tekrar ölçtürmeliyim?'],
    urgent: 'Nefes darlığı, göğüs ağrısı, bayılma ya da durmayan kanama varsa',
  },
  {
    id: 'bagisiklik',
    where: 'Savunma hücrelerin kemik iliğinde doğar',
    short: 'Savunma',
    structure: 'bones',
    tests: ['wbc', 'crp', 'hs-crp', 'esr', 'neutrophil', 'lymphocyte', 'monocyte', 'eosinophil', 'basophil', 'ig-abs', 'ig-pct'],
    title: (h) => {
      if (h('high', 'crp', 'hs-crp', 'esr')) return 'Vücudunda iltihap işareti var';
      if (h('high', 'wbc')) return 'Savunma hücrelerin artmış';
      if (h('low', 'wbc')) return 'Savunma hücrelerin azalmış';
      return 'Savunma hücrelerinin dağılımı farklı';
    },
    place: 'Beyaz kan hücreleri vücudu mikroplara karşı korur. Onlar da kemik iliğinde yapılır ve kanla her yere gider.',
    meaning: (h) => {
      const out: string[] = [];
      if (h('high', 'crp', 'hs-crp', 'esr')) out.push('Kanındaki iltihap göstergesi yüksek. Soğuk algınlığından başka enfeksiyonlara, yaralanmaya ya da romatizmal hastalıklara kadar çok şey bunu yapabilir; nerede olduğunu söylemez.');
      if (h('high', 'wbc', 'neutrophil')) out.push('Vücudun daha çok savunma hücresi üretmiş. En sık neden enfeksiyondur; stres, sigara ve kortizonlu ilaçlar da artırır.');
      else if (h('low', 'wbc', 'neutrophil')) out.push('Savunma hücreleri beklenenden az. Geçirilen bir virüs ya da bazı ilaçlar bunu yapabilir.');
      else if (!out.length) out.push('Savunma hücresi türlerinin oranı beklenenden farklı. Yakında geçirilen enfeksiyon, alerji, stres ya da ilaçlar etkileyebilir.');
      return out.join(' ');
    },
    scene: { id: 'kan', stage: 4 },
    ask: ['Bu değer yakında geçirdiğim bir enfeksiyondan olabilir mi?', 'Kullandığım ilaçlar etkilemiş olabilir mi?', 'Ne zaman tekrar bakılmalı?'],
    urgent: 'Yüksek ateşle titreme, ense sertliği, nefes darlığı ya da bilinç bulanıklığı varsa',
  },
  {
    id: 'pihti',
    where: 'Kanamayı durdurma işi burada başlar',
    short: 'Pıhtılaşma',
    structure: (h) => (h('high', 'platelet', 'plateletcrit') || h('low', 'platelet', 'plateletcrit') ? 'bones' : 'liver'),
    tests: ['platelet', 'plateletcrit', 'mpv', 'pdw', 'inr', 'pt', 'aptt', 'fibrinogen', 'd-dimer'],
    title: (h) => {
      if (h('low', 'platelet')) return 'Kanamayı durduran hücrelerin az';
      if (h('high', 'platelet')) return 'Kanamayı durduran hücrelerin fazla';
      if (h('high', 'd-dimer')) return 'Pıhtı göstergesi yüksek';
      if (h('high', 'inr', 'pt', 'aptt')) return 'Kanın normalden geç pıhtılaşıyor olabilir';
      return 'Pıhtılaşma ölçümlerinde fark var';
    },
    place: 'Bir yerin kesildiğinde kan pulcukları deliği kapatır, karaciğerin yaptığı proteinler de pıhtıyı sağlamlaştırır.',
    meaning: (h) => {
      if (h('low', 'platelet')) return 'Kan pulcukları azaldığında morarma ve kanama kolaylaşabilir. Virüsler ve ilaçlar bunu yapabilir; bazen de tüpte kümelenme yüzünden yanlışlıkla düşük çıkar.';
      if (h('high', 'platelet')) return 'Kan pulcukları artmış. En sık iltihap, yakında geçirilen ameliyat ya da demir azlığıyla birlikte görülür.';
      if (h('high', 'd-dimer')) return 'Vücutta pıhtı yapılıp çözüldüğünde artar. Enfeksiyon, ameliyat, gebelik ve ileri yaş da artırır; tek başına pıhtı var demek değildir.';
      if (h('high', 'inr', 'pt', 'aptt')) return 'Kanın pıhtılaşması uzamış görünüyor. Kan sulandırıcı kullanıyorsan bu beklenen bir sonuç olabilir.';
      return 'Pıhtılaşmayla ilgili ölçümlerden biri beklenenden farklı. Diğer kan değerleriyle birlikte değerlendirilir.';
    },
    scene: { id: 'kan', stage: 3 },
    ask: ['Kullandığım bir ilaç bu sonucu etkilemiş olabilir mi?', 'Ölçüm yeni bir örnekle tekrarlanmalı mı?', 'Ameliyat ya da diş çekiminden önce dikkat etmem gereken bir şey var mı?'],
    urgent: 'Durmayan kanama, siyah dışkı, tek bacakta ağrılı şişlik ya da ani nefes darlığı varsa',
  },
  {
    id: 'karaciger',
    where: 'Burası karaciğerin',
    short: 'Karaciğer',
    structure: 'liver',
    tests: ['alt', 'ast', 'ggt', 'alp', 'bilirubin-total', 'bilirubin-direct', 'bilirubin-indirect', 'albumin', 'total-protein', 'globulin', 'ldh'],
    title: (h) => {
      if (h('high', 'alt', 'ast', 'ggt', 'alp')) return 'Karaciğer enzimlerin yüksek';
      if (h('high', 'bilirubin-total', 'bilirubin-direct', 'bilirubin-indirect')) return 'Safra boyan (bilirubin) yüksek';
      if (h('low', 'albumin', 'total-protein')) return 'Kan proteinin düşük';
      return 'Karaciğerle ilgili bir değer farklı';
    },
    place: 'Karaciğer kanı süzer, yediklerini işler, safra ve kan proteinleri yapar.',
    meaning: (h) => {
      const out: string[] = [];
      if (h('high', 'alt', 'ast')) out.push('Bu enzimler hücrelerin içinde çalışır; hücreler zorlanınca kana daha çok geçer. Yağlanma, ilaçlar, alkol, enfeksiyon ve ağır spor bunu yapabilir.');
      if (h('high', 'ggt', 'alp')) out.push('Safra yollarıyla ilgili enzimler de yükselmiş; safra akışı, ilaçlar ya da alkol etkileyebilir.');
      if (h('high', 'bilirubin-total', 'bilirubin-direct', 'bilirubin-indirect')) out.push('Bilirubin, eski kan hücrelerinden kalan sarı boyadır. Safrayla atılamazsa ya da kan hücreleri hızlı yıkılırsa birikir; zararsız, doğuştan bir özellik de olabilir.');
      if (h('low', 'albumin', 'total-protein')) out.push('Kan proteini azalmış. Yetersiz beslenme, uzun süren iltihap, karaciğer ya da böbrek bunu etkileyebilir.');
      if (!out.length) out.push('Bu değer karaciğerle de ilgilidir ama tek başına bir organı göstermez.');
      return out.join(' ');
    },
    scene: { id: 'lobul', stage: 4 },
    ask: ['Bu yüksekliğin nedeni ne olabilir, ultrason gerekir mi?', 'Kullandığım ilaç ve takviyeler karaciğerimi etkiliyor olabilir mi?', 'Ne zaman tekrar ölçtürmeliyim?'],
    urgent: 'Gözlerinde ya da cildinde sararma, bilinç bulanıklığı veya durmayan kusma varsa',
  },
  {
    id: 'bobrek',
    where: 'Bunlar böbreklerin',
    short: 'Böbrek',
    structure: 'kidneys',
    tests: ['creatinine', 'egfr', 'urea', 'bun', 'urine-creatinine', 'urine-microalbumin', 'urine-protein'],
    title: (h) => {
      if (h('high', 'creatinine') || h('low', 'egfr')) return 'Böbreklerin daha yavaş süzüyor olabilir';
      if (h('high', 'urine-microalbumin', 'urine-protein')) return 'İdrarında protein var';
      if (h('high', 'urea', 'bun')) return 'Kanında üre yüksek';
      return 'Böbrekle ilgili bir değer farklı';
    },
    place: 'Böbrekler kanı durmadan süzer; atıkları ve fazla suyu idrarla dışarı atar.',
    meaning: (h) => {
      const out: string[] = [];
      if (h('high', 'creatinine', 'urea', 'bun') || h('low', 'egfr')) out.push('Süzülmesi gereken atıklar kanda biraz fazla kalmış. Az su içmek, ağır spor, çok protein yemek ve bazı ilaçlar bunu geçici olarak yapabilir.');
      if (h('high', 'urine-microalbumin', 'urine-protein')) out.push('Süzgeç normalde proteini kanda tutar; idrara kaçması süzgecin etkilendiğini gösterebilir. Ateş, spor ve idrar yolu enfeksiyonu da geçici olarak artırır.');
      if (!out.length) out.push('Bu değer su dengesi ve kas yapısından da etkilenir; diğer böbrek ölçümleriyle birlikte okunur.');
      out.push(SINGLE);
      return out.join(' ');
    },
    scene: { id: 'nefron', stage: 3 },
    ask: ['Tekrar ölçüm ya da idrar testi gerekir mi?', 'Kullandığım ilaçlar böbreğimi etkiler mi?', 'Günde ne kadar su içmeliyim?'],
    urgent: 'İdrarın çok azaldıysa ya da kesildiyse, yüzün ve bacakların şiştiyse veya nefes darlığı varsa',
  },
  {
    id: 'tuz',
    where: 'Mineral dengeni böbreklerin kurar',
    short: 'Tuz ve mineral',
    structure: 'kidneys',
    tests: ['sodium', 'potassium', 'chloride', 'calcium', 'calcium-ionized', 'magnesium', 'phosphorus'],
    title: (h) => {
      if (h('high', 'potassium')) return 'Potasyumun yüksek';
      if (h('low', 'potassium')) return 'Potasyumun düşük';
      if (h('high', 'sodium')) return 'Sodyumun yüksek';
      if (h('low', 'sodium')) return 'Sodyumun düşük';
      if (h('high', 'calcium', 'calcium-ionized')) return 'Kalsiyumun yüksek';
      if (h('low', 'calcium', 'calcium-ionized')) return 'Kalsiyumun düşük';
      return 'Mineral dengende fark var';
    },
    place: 'Sodyum, potasyum ve kalsiyum gibi mineraller kasların, sinirlerin ve kalbin çalışmasını sağlar. Dengeyi en çok böbrekler kurar.',
    meaning: (h) => {
      const out: string[] = [];
      if (h('high', 'potassium') || h('low', 'potassium')) out.push('Potasyum kalbin ritmini etkiler. İlaçlar, kusma, ishal ve böbrekler değiştirebilir; kan alınırken hücreler parçalanırsa yanlışlıkla yüksek de çıkabilir.');
      if (h('high', 'sodium') || h('low', 'sodium')) out.push('Sodyum çoğunlukla vücuttaki su dengesini gösterir. Çok ya da az sıvı, kusma, ishal ve bazı ilaçlar değiştirir.');
      if (h('high', 'calcium', 'calcium-ionized') || h('low', 'calcium', 'calcium-ionized')) out.push('Kalsiyum kemik, kas ve sinirler için gerekir. D vitamini, böbrekler ve boyundaki küçük bezler onu ayarlar.');
      if (!out.length) out.push('Beslenme, sıvı kaybı, ilaçlar ve böbrekler mineral dengesini değiştirebilir.');
      return out.join(' ');
    },
    scene: { id: 'nefron', stage: 3 },
    ask: ['Bu ölçüm hemen tekrarlanmalı mı?', 'Kullandığım bir ilaç bunu etkilemiş olabilir mi?', 'Beslenmemde değiştirmem gereken bir şey var mı?'],
    urgent: 'Çarpıntı, belirgin kas güçsüzlüğü, nöbet ya da bilinç bulanıklığı varsa',
  },
  {
    id: 'seker',
    where: 'Burası pankreasın',
    short: 'Şeker',
    structure: 'pancreas',
    tests: ['glucose', 'hba1c', 'insulin'],
    title: (h) => {
      if (h('low', 'glucose')) return 'Kan şekerin düşük';
      if (h('high', 'glucose', 'hba1c')) return 'Kan şekerin yüksek';
      return 'İnsülin değerin farklı';
    },
    place: 'Pankreas insülin yapar. İnsülin, kandaki şekerin hücrelere girmesini sağlayan anahtardır.',
    meaning: (h) => {
      if (h('low', 'glucose')) return 'Kanındaki şeker beklenenden az. Uzun açlık ve şeker ilaçları bunu yapabilir. Titreme, terleme ya da baş dönmesi oluyorsa önemlidir.';
      if (h('high', 'glucose', 'hba1c')) return `Şeker hücrelere yeterince girmiyor, kanda kalıyor olabilir. ${h('high', 'hba1c') ? 'HbA1c son aylardaki ortalamayı gösterdiği için bir günlük yemekten etkilenmez. ' : 'Aç mı tok mu ölçüldüğü ve stres sonucu değiştirir. '}Şeker hastalığı kararını hekim, gerekirse ölçümü tekrarlayarak verir.`;
      return 'İnsülin, aç ya da tok olmana göre çok değişir; kan şekeriyle birlikte okunur.';
    },
    scene: { id: 'adacik', stage: 4 },
    ask: ['Şeker açısından tekrar ölçüm ya da başka bir test gerekir mi?', 'Beslenme ve hareket için hedefim ne olmalı?', 'Göz ve böbrek kontrolü gerekir mi?'],
    urgent: 'Çok susama ve sık idrarla birlikte kusma, derin hızlı soluma ya da bilinç bulanıklığı varsa',
  },
  {
    id: 'yag',
    where: 'Bunlar kalbini besleyen damarlar',
    short: 'Kan yağları',
    structure: 'coronary-arteries',
    tests: ['cholesterol-total', 'ldl', 'hdl', 'triglyceride', 'non-hdl', 'vldl', 'homocysteine'],
    title: (h) => {
      if (h('high', 'ldl', 'cholesterol-total', 'non-hdl')) return 'Kolesterolün yüksek';
      if (h('high', 'triglyceride', 'vldl')) return 'Kan yağın (trigliserit) yüksek';
      if (h('low', 'hdl')) return 'Koruyucu kolesterolün düşük';
      if (h('high', 'homocysteine')) return 'Homosisteinin yüksek';
      return 'Kan yağlarında fark var';
    },
    place: 'Kan yağları damarlarında dolaşır. Kalbi besleyen damarlar ince olduğu için bu yağlardan ilk etkilenenlerdendir.',
    meaning: (h) => {
      const out: string[] = [];
      if (h('high', 'ldl', 'cholesterol-total', 'non-hdl')) out.push('Fazla kolesterol yıllar içinde damar duvarında birikebilir. Bu bugün damarın tıkalı demek değildir; uzun vadeli bir risktir.');
      if (h('high', 'triglyceride', 'vldl')) out.push('Trigliserit yemekten, şekerli gıdadan ve alkolden çok etkilenir; tokken ölçüldüyse yüksek çıkabilir.');
      if (h('low', 'hdl')) out.push('HDL, fazla yağı damarlardan toplamaya yardım eder; düşük olması istenmez.');
      if (h('high', 'homocysteine')) out.push('Homosistein, B12 ya da folat azaldığında yükselebilir.');
      if (!out.length) out.push('Kan yağlarından biri beklenenden farklı; risk, yaş, tansiyon ve sigarayla birlikte hesaplanır.');
      return out.join(' ');
    },
    scene: { id: 'damar', stage: 2 },
    ask: ['Yaşıma ve tansiyonuma göre kalp damar riskim ne?', 'Önce beslenme ve hareketle mi başlamalıyım?', 'Ne zaman tekrar ölçtürmeliyim?'],
    urgent: 'Göğüste baskı ya da ağrı, yüzde kayma, kolda güçsüzlük veya konuşma bozukluğu varsa',
  },
  {
    id: 'tiroid',
    where: 'Burası tiroidin',
    short: 'Tiroid',
    structure: 'thyroid',
    tests: ['tsh', 'ft4', 'ft3', 'anti-tpo', 'anti-tg'],
    title: (h) => {
      if (h('low', 'ft4') || (h('high', 'tsh') && !h('high', 'ft4', 'ft3'))) return 'Tiroidin yavaş çalışıyor olabilir';
      if (h('high', 'ft4', 'ft3') || h('low', 'tsh')) return 'Tiroidin hızlı çalışıyor olabilir';
      if (h('high', 'anti-tpo', 'anti-tg')) return 'Tiroid antikorun yüksek';
      return 'Tiroid değerlerinde fark var';
    },
    place: 'Tiroid boynunun önünde, kelebek biçiminde bir bezdir. Vücudunun çalışma hızını ayarlar.',
    meaning: (h) => {
      const out: string[] = [];
      if (h('low', 'ft4') || (h('high', 'tsh') && !h('high', 'ft4', 'ft3'))) out.push('Beyin tiroide “daha çok çalış” diyor olabilir. Yavaş çalışınca halsizlik, üşüme ve kilo alma görülebilir.');
      else if (h('high', 'ft4', 'ft3') || h('low', 'tsh')) out.push('Beyin tiroide “yavaşla” diyor olabilir. Hızlı çalışınca çarpıntı, terleme ve kilo kaybı görülebilir.');
      if (h('high', 'anti-tpo', 'anti-tg')) out.push('Bağışıklık sistemi tiroide karşı antikor yapmış; bu, bezin zamanla etkilenebileceğini gösterir.');
      if (!out.length) out.push('Tiroid değerlerinden biri beklenenden farklı; hepsi birlikte okunur.');
      out.push('Biotin (saç ve tırnak vitamini) bu ölçümleri yanıltabilir.');
      return out.join(' ');
    },
    scene: { id: 'folikul', stage: 4 },
    ask: ['Tiroid ölçümlerim tekrarlanmalı mı?', 'Boyun ultrasonu gerekir mi?', 'Kullandığım vitamin ve ilaçlar sonucu etkiler mi?'],
    urgent: 'Çok hızlı çarpıntı, yüksek ateş, bilinç bulanıklığı ya da nefes almayı zorlaştıran boyun şişliği varsa',
  },
  {
    id: 'dvitamini',
    where: 'D vitamini en çok kemiklerine yarar',
    short: 'D vitamini',
    structure: 'bones',
    tests: ['vitamin-d'],
    title: (h) => (h('high', 'vitamin-d') ? 'D vitaminin yüksek' : 'D vitaminin düşük'),
    place: 'D vitamini en çok güneşle cildinde yapılır. Kalsiyumun kemiklerine yerleşmesine yardım eder.',
    meaning: (h) => (h('high', 'vitamin-d') ? 'Genellikle fazla takviye almaktan olur ve kalsiyumu yükseltebilir. Güneşten fazlası olmaz.' : 'Çok sık görülür. Az güneş, koyu ya da kapalı giyim ve kış ayları düşürür. Uzun sürerse kemik ve kaslar etkilenebilir.'),
    scene: { id: 'ilik', stage: 2 },
    ask: ['Takviye almam gerekir mi, ne kadar ve ne süreyle?', 'Kalsiyumuma da bakılmalı mı?', 'Ne zaman tekrar ölçtürmeliyim?'],
    urgent: 'Kasılma nöbeti, belirgin güçsüzlük ya da çok fazla D vitamini aldıktan sonra kusma ve sersemlik varsa',
  },
  {
    id: 'pankreas',
    where: 'Burası pankreasın',
    short: 'Pankreas',
    structure: 'pancreas',
    tests: ['amylase', 'lipase'],
    title: (h) => (h('high', 'amylase', 'lipase') ? 'Pankreas enzimlerin yüksek' : 'Pankreas enzimlerin düşük'),
    place: 'Pankreas midenin arkasındadır. Yemeği parçalayan enzimleri bağırsağa gönderir.',
    meaning: (h) => (h('high', 'amylase', 'lipase') ? 'Enzimler bağırsak yerine kana daha çok geçmiş. Pankreasın tahrişi bunu yapabilir; amilaz tükürük bezinden de gelir, böbrekler ve ilaçlar da etkiler.' : 'Tek başına düşüklük çoğunlukla önemli değildir; şikâyetlerinle birlikte değerlendirilir.'),
    scene: { id: 'adacik', stage: 0 },
    ask: ['Karın ağrım olursa ne yapmalıyım?', 'Safra kesesi için ultrason gerekir mi?', 'Ölçüm tekrarlanmalı mı?'],
    urgent: 'Sırta vuran şiddetli karın ağrısı, durmayan kusma ya da ateş varsa',
  },
  {
    id: 'oksijen',
    where: 'Bunlar akciğerlerin',
    short: 'Solunum',
    structure: 'lungs',
    tests: ['ph', 'pco2', 'po2', 'hco3', 'base-excess', 'so2', 'o2hb', 'cohb'],
    title: (h) => {
      if (h('high', 'cohb')) return 'Kanında karbonmonoksit var';
      if (h('low', 'po2', 'so2', 'o2hb')) return 'Kan oksijenin düşük';
      return 'Kanının asit dengesi farklı';
    },
    place: 'Akciğerlerdeki minik keseciklerde kan oksijen alır, karbondioksiti bırakır. Böbreklerle birlikte kanın asit dengesini korur.',
    meaning: (h) => {
      if (h('high', 'cohb')) return 'Karbonmonoksit, oksijenin yerini tutan kokusuz bir gazdır. Sigara biraz yükseltir; soba, şofben, mangal ve egzoz tehlikeli olabilir.';
      if (h('low', 'po2', 'so2', 'o2hb')) return 'Kandaki oksijen beklenenden az. Kan toplardamardan alındıysa bu normal olabilir; örneğin nereden alındığını sormak gerekir.';
      return 'Akciğerler ve böbrekler dengeyi birlikte kurar; biri değişince diğeri telafi etmeye çalışır. Örneğin atardamardan mı toplardamardan mı alındığı da sonucu değiştirir.';
    },
    scene: { id: 'alveol', stage: 2 },
    ask: ['Kan atardamardan mı toplardamardan mı alındı?', 'Bu değişiklik akciğerden mi, böbrekten mi kaynaklanıyor?', 'Ölçüm tekrarlanmalı mı?'],
    urgent: 'Nefes darlığı, dudaklarda morarma, bilinç bulanıklığı ya da soba veya şofben yanındayken baş ağrısı varsa',
  },
  {
    id: 'kas',
    where: 'Bunlar kasların',
    short: 'Kas',
    structure: 'skeletal-muscle',
    tests: ['ck', 'lactate'],
    title: (h) => {
      if (h('high', 'ck')) return 'Kas enzimin yüksek';
      if (h('high', 'lactate')) return 'Laktatın yüksek';
      return 'Kasla ilgili bir değer farklı';
    },
    place: 'Kasların çalışırken enerji yakar. Çok zorlandığında içindeki bazı maddeler kana karışır.',
    meaning: (h) => {
      const out: string[] = [];
      if (h('high', 'ck')) out.push('En sık nedeni ağır spor, düşme ya da iğnedir. Bazı kolesterol ilaçları da artırabilir.');
      if (h('high', 'lactate')) out.push('Laktat, dokular yeterince oksijen alamadığında ya da çok çalıştığında artar. Kan alınırken kolun uzun süre sıkılması da yükseltebilir.');
      if (!out.length) out.push('Bu değerin düşük olması çoğunlukla önem taşımaz.');
      return out.join(' ');
    },
    ask: ['Spor ya da ilaçlarım bunu yapmış olabilir mi?', 'Birkaç gün dinlenip tekrar ölçtürmeli miyim?', 'Böbreklerime de bakılmalı mı?'],
    urgent: 'Çay renginde idrar, şiddetli kas ağrısı, göğüs ağrısı ya da bilinç bulanıklığı varsa',
  },
  {
    id: 'urik',
    where: 'Ürik asidi böbreklerin atar',
    short: 'Ürik asit',
    structure: 'kidneys',
    tests: ['uric-acid'],
    title: (h) => (h('high', 'uric-acid') ? 'Ürik asidin yüksek' : 'Ürik asidin düşük'),
    place: 'Ürik asit, yediklerinin ve eski hücrelerin atığıdır. Büyük bölümünü böbrekler idrarla atar.',
    meaning: (h) => (h('high', 'uric-acid') ? 'Et, sakatat, alkol ve şekerli içecekler artırır; böbrekler az atınca da birikir. Bazı kişilerde eklemde gut ağrısına ya da böbrek taşına yol açar, birçok kişide hiç belirti vermez.' : 'Düşüklük çoğunlukla sorun değildir; ilaçlar ve beslenme etkileyebilir.'),
    scene: { id: 'nefron', stage: 3 },
    ask: ['Şikâyetim yoksa yalnız beslenme yeterli mi?', 'Kullandığım bir ilaç bunu etkiliyor olabilir mi?', 'Böbrek taşı için bakılmalı mı?'],
    urgent: 'Bir eklemde ani şiddetli ağrı ve kızarıklıkla birlikte ateş ya da dayanılmaz yan ağrısı varsa',
  },
  {
    id: 'hormon',
    where: (h) => (adrenal(h) ? 'Bunlar böbreküstü bezlerin' : 'Hormonlarını yöneten küçük bez burada'),
    short: 'Hormonlar',
    structure: (h) => (adrenal(h) ? 'adrenals' : 'pituitary'),
    tests: ['cortisol', 'prolactin', 'testosterone', 'estradiol', 'progesterone', 'fsh', 'lh', 'dhea-s'],
    title: (h) => {
      if (h('high', 'prolactin')) return 'Süt hormonun (prolaktin) yüksek';
      if (h('high', 'cortisol')) return 'Stres hormonun (kortizol) yüksek';
      if (h('low', 'cortisol')) return 'Stres hormonun (kortizol) düşük';
      if (h('low', 'testosterone')) return 'Testosteronun düşük';
      return 'Hormon değerlerinde fark var';
    },
    place: (h) => adrenal(h) ? 'Hormonlar kanla taşınan mesajlardır. Bu iki küçük bez böbreklerinin üstünde durur; strese ve tuz dengesine göre hormon yapar.' : 'Hormonlar kanla taşınan mesajlardır. Beynin altındaki hipofiz bezi, diğer bezlere ne zaman çalışacaklarını söyler.',
    meaning: () => 'Hormonlar günün saatine, adet dönemine, yaşa, uykuya, strese ve ilaçlara göre çok değişir. Bu yüzden ne zaman kan verdiğin sonucu anlamak için önemlidir.',
    ask: ['Kan doğru saatte ya da adet gününde mi alındı?', 'Kullandığım ilaçlar bu hormonu etkiler mi?', 'Ölçüm tekrarlanmalı mı?'],
    urgent: 'Ani görme kaybı, şiddetli baş ağrısı, bayılma ya da durmayan kusma varsa',
  },
  {
    id: 'gebelik',
    where: 'Burası rahim',
    short: 'Gebelik',
    structure: 'uterus',
    tests: ['bhcg'],
    title: () => 'Gebelik hormonun (beta-hCG) aralık dışında',
    place: 'Bu hormon en çok gebelikte, bebeğin eşi (plasenta) tarafından yapılır.',
    meaning: () => 'Yükselmesinin en sık nedeni gebeliktir. Daha seyrek başka nedenleri de olabilir; kesin sonuç muayene ve ultrasonla anlaşılır.',
    ask: ['Gebelik açısından ne zaman ultrason gerekir?', 'Ölçüm iki gün sonra tekrarlanmalı mı?', 'Kullandığım ilaçları kesmeden önce ne yapmalıyım?'],
    urgent: 'Şiddetli kasık ağrısı, omuza vuran ağrı, bayılma ya da kanama varsa',
  },
  {
    id: 'prostat',
    where: 'Burası prostat',
    short: 'Prostat',
    structure: 'prostate',
    tests: ['psa', 'free-psa'],
    title: (h) => (h('high', 'psa') ? 'Prostat testin (PSA) yüksek' : 'Prostat testinde fark var'),
    place: 'Prostat, erkeklerde idrar torbasının hemen altında duran ceviz büyüklüğünde bir bezdir.',
    meaning: () => 'PSA prostatın yaptığı bir proteindir. Yaşla büyüyen prostat, enfeksiyon, bisiklete binme ve yakın zamanda boşalma da artırır. Yükselmesi kanser demek değildir ama hekimle konuşulmalıdır.',
    ask: ['Ölçüm birkaç hafta sonra tekrarlanmalı mı?', 'Muayene ya da MR gerekir mi?', 'Ailemde prostat kanseri varsa ne değişir?'],
    urgent: 'Hiç idrar yapamıyorsan, idrarında bol kan ya da ateş ve titreme varsa',
  },
];

/** Aynı ailedeki yüzde/sayım testleri ("neutrophil-pct", "lymphocyte-abs"…) kök adıyla eşleşir. */
const FAMILY = /^(neutrophil|lymphocyte|monocyte|eosinophil|basophil)/;
const rootKey = (k: string) => FAMILY.exec(k)?.[1] ?? k;
const THEME_OF = new Map(THEMES.flatMap((t) => t.tests.map((k) => [k, t] as const)));

/** Bir testin konusu (kapsam denetimi testlerde kullanılır). */
export const storyThemeOf = (testKey: string): string | undefined => THEME_OF.get(rootKey(testKey))?.id;

const DEFAULT_ASK = ['Bu sonuç benim için ne anlama geliyor?', 'Tekrar ölçüm gerekir mi, ne zaman?'];
const DEFAULT_URGENT = 'Göğüs ağrısı, nefes darlığı, bayılma ya da bilinç bulanıklığı varsa';

const weight = (x: Finding) => (x.critical ? 10 : 0) + SEVERITY_WEIGHT[x.severity];
const byWeight = (a: Finding, b: Finding) => weight(b) - weight(a) || Math.abs(b.deviation ?? 0) - Math.abs(a.deviation ?? 0);

/** Aralık dışı sonuçlardan konular; en önemlisi başta. Hiçbiri atılmaz, sıralanır. */
/** @param sex Biliniyorsa: karşı cinse özgü organ anlatılmaz (ör. erkekte beta-hCG için rahim). */
export function storyTopics(interp: Pick<Interpretation, 'findings'>, sex: Sex = 'unspecified'): StoryTopic[] {
  const fits = (id: string) => sex === 'unspecified' || (structureById.get(id)?.sex ?? sex) === sex;
  const groups = new Map<string, { theme?: Theme; findings: Finding[] }>();
  for (const x of interp.findings) {
    if (x.status !== 'high' && x.status !== 'low') continue;
    const own = THEME_OF.get(rootKey(x.testKey));
    const theme = own && (typeof own.structure === 'function' || fits(own.structure)) ? own : undefined;
    const id = theme?.id ?? `test-${x.testKey}`;
    const g = groups.get(id) ?? { theme, findings: [] };
    g.findings.push(x);
    groups.set(id, g);
  }
  const topics = [...groups].map(([id, { theme, findings }]): StoryTopic => {
    findings.sort(byWeight);
    const has: Has = (dir, ...keys) => findings.some((x) => x.status === dir && keys.includes(rootKey(x.testKey)));
    // Başlık hangi sonuca dayanıyorsa o sonuç başta gösterilir (acil değer hep önce): "Kan değerin düşük" → hemoglobin
    let hit: Finding | undefined;
    const title = theme?.title((dir, ...keys) => {
      const x = findings.find((y) => y.status === dir && keys.includes(rootKey(y.testKey)));
      if (x) hit = x;
      return !!x;
    });
    const lead = findings.find((x) => x.critical) ?? hit;
    if (lead) findings.sort((a, b) => Number(b === lead) - Number(a === lead));
    const first = findings[0]!;
    const structure = theme ? (typeof theme.structure === 'function' ? theme.structure(has) : theme.structure) : (first.structures.find(fits) ?? 'aorta');
    const content = CONTENT[first.testKey];
    return {
      id,
      title: title ?? `${first.name} ${first.status === 'high' ? 'yüksek' : 'düşük'}`,
      short: theme?.short ?? first.name,
      structure,
      structureName: structureById.get(structure)?.nameTr ?? structure,
      where: theme ? (typeof theme.where === 'function' ? theme.where(has) : theme.where) : 'İlgili yer burası',
      place: (typeof theme?.place === 'function' ? theme.place(has) : theme?.place) ?? content?.what ?? testByKey.get(first.testKey)?.nameTr ?? '',
      meaning: theme ? theme.meaning(has) : ((first.status === 'high' ? content?.high : content?.low) ?? SINGLE),
      ...(theme?.scene ? { scene: theme.scene } : {}),
      ask: theme?.ask ?? content?.askDoctor ?? DEFAULT_ASK,
      urgentSigns: theme?.urgent ?? DEFAULT_URGENT,
      critical: findings.some((x) => x.critical),
      findings,
    };
  });
  const top = (t: StoryTopic) => Math.max(...t.findings.map(weight));
  return topics.sort((a, b) => top(b) - top(a) || b.findings.length - a.findings.length);
}

/** Özet ekranında öne çıkarılan konu sayısı. */
export const STORY_TOP = 3;

export interface StorySummary {
  total: number;
  inRange: number;
  outOfRange: number;
  /** Aralığı olmayan ya da değerlendirilemeyen sonuç sayısı. */
  unknown: number;
  headline: string;
}

export function storySummary(interp: Pick<Interpretation, 'findings'>, topics: StoryTopic[], extra: { inRange?: number; outOfRange?: number; unknown?: number } = {}): StorySummary {
  const n = (f: (x: Finding) => boolean) => interp.findings.filter(f).length;
  const inRange = n((x) => x.status === 'normal') + (extra.inRange ?? 0);
  const outOfRange = n((x) => x.status === 'high' || x.status === 'low') + (extra.outOfRange ?? 0);
  const unknown = n((x) => x.status === 'unknown') + (extra.unknown ?? 0);
  const headline = topics.some((t) => t.critical)
    ? 'Beklememesi gereken bir değer var'
    : topics.length
      ? topics.length === 1
        ? 'Konuşmaya değer 1 konu var'
        : `Konuşmaya değer ${topics.length} konu var`
      : outOfRange
        ? 'Aralık dışında sonuç var'
        : inRange
          ? 'Okunan değerlerin raporundaki aralıkta'
          : 'Karşılaştırılabilecek bir aralık yok';
  return { total: inRange + outOfRange + unknown, inRange, outOfRange, unknown, headline };
}

/** "Sınırın biraz üstünde" gibi gündelik sapma ifadesi. */
export function plainDeviation(x: Pick<Finding, 'status' | 'severity' | 'critical'>): string {
  if (x.status !== 'high' && x.status !== 'low') return x.status === 'normal' ? 'Raporundaki aralıkta' : 'Karşılaştıracak aralık yok';
  const side = x.status === 'high' ? 'üstünde' : 'altında';
  if (x.critical || x.severity === 'marked') return `Sınırın epey ${side}`;
  if (x.severity === 'moderate') return `Sınırın belirgin ${side}`;
  return `Sınırın biraz ${side}`;
}
