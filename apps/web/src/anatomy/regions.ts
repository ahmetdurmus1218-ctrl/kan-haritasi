import type { Box3, Vector3 } from 'three';

/**
 * Modelde tek parça (tek ağ) olan ama anatomide adlandırılmış bölgeleri bulunan yapılar. Bölge, yüzeydeki noktanın
 * yapının kutusundaki yerinden okunur (0–1; x: kişinin sağından soluna, y: aşağıdan yukarı, z: arkadan öne).
 * Sınırlar yaklaşıktır: komşu bölgeler gerçekte de keskin bir çizgiyle ayrılmaz.
 */
export interface Region {
  key: string;
  name: string;
  /** Etikette görünen tek kısa cümle. */
  text: string;
  /** Dokununca açılan açıklama. */
  info: string;
  at: (x: number, y: number, z: number) => boolean;
}

export const REGIONS: Record<string, Region[]> = {
  stomach: [
    { key: 'pylorus', name: 'Pilor', text: 'Onikiparmak bağırsağına açılan kapı', info: 'Midenin çıkışı. Halka biçimli kası, içeriği onikiparmak bağırsağına azar azar bırakır.', at: (x, y) => x < 0.2 && y < 0.4 },
    { key: 'antrum', name: 'Antrum', text: 'Besini öğütüp küçük parçalara ayırır', info: 'Çıkıştan önceki bölüm. Güçlü kasılmalarla besini öğütür; G hücreleri gastrin salgılar.', at: (x, y) => x < 0.62 && y < 0.32 },
    { key: 'cardia', name: 'Kardiya', text: 'Yemek borusunun mideye açıldığı yer', info: 'Yemek borusunun mideye açıldığı dar bölge. Buradaki kapanma, mide içeriğinin geri kaçmasını önler.', at: (x, y) => x < 0.45 && y > 0.8 },
    { key: 'fundus', name: 'Fundus', text: 'Üstteki kubbe; yutulan hava burada toplanır', info: 'Midenin üst kubbesi. Yutulan hava burada toplanır; besin geldikçe gevşeyip genişler.', at: (_x, y) => y > 0.8 },
    { key: 'corpus', name: 'Mide gövdesi', text: 'Asit ve iç faktör burada salgılanır', info: 'Midenin en büyük bölümü. Parietal hücreler asit ve iç faktör, esas hücreler pepsinojen salgılar.', at: () => true },
  ],
  esophagus: [
    { key: 'cervical', name: 'Boyun bölümü', text: 'Lokmayı yutaktan alan ilk kısım', info: 'Yemek borusunun boyundaki kısmı. Duvarında iskelet kası bulunur; yutma burada başlar.', at: (_x, y) => y > 0.82 },
    { key: 'abdominal', name: 'Karın bölümü', text: 'Diyaframı geçip mideye ulaşan kısa kısım', info: 'Diyaframın altındaki kısa bölüm; mideye (kardiya) açılır.', at: (_x, y) => y < 0.09 },
    { key: 'thoracic', name: 'Göğüs bölümü', text: 'Kalbin arkasından inen en uzun kısım', info: 'En uzun bölüm. Soluk borusunun ve kalbin arkasından iner; lokmayı sırayla kasılarak taşır.', at: () => true },
  ],
  pituitary: [
    { key: 'stalk', name: 'Hipofiz sapı', text: 'Bezi hipotalamusa bağlar', info: 'Hipofizi hipotalamusa bağlayan sap; hormonları ve damarları taşır.', at: (_x, y) => y > 0.68 },
    { key: 'anterior', name: 'Ön lob', text: 'TSH, ACTH, FSH, LH, GH ve prolaktin salgılar', info: 'Bezin büyük bölümü. TSH, ACTH, FSH, LH, büyüme hormonu ve prolaktini üretip salgılar.', at: (_x, _y, z) => z > 0.4 },
    { key: 'posterior', name: 'Arka lob', text: 'Oksitosin ve ADH’yi depolayıp salar', info: 'Hipotalamusta üretilen oksitosin ve ADH burada depolanır ve kana verilir.', at: () => true },
  ],
  diaphragm: [
    { key: 'crura', name: 'Diyafram bacakları', text: 'Omurgaya tutunan kalın kas uçları', info: 'Bel omurlarına tutunan kas uçları (krus). Aort bunların arkasından geçer.', at: (x, y) => y < 0.3 && x > 0.36 && x < 0.62 },
    { key: 'right', name: 'Sağ kubbe', text: 'Altında karaciğer olduğu için daha yüksektir', info: 'Diyaframın sağ kubbesi. Altında karaciğer bulunduğundan soldakinden biraz yüksektir.', at: (x) => x < 0.5 },
    { key: 'left', name: 'Sol kubbe', text: 'Altında mide ve dalak bulunur', info: 'Diyaframın sol kubbesi. Üstünde kalp ve sol akciğer, altında mide ve dalak bulunur.', at: () => true },
  ],
};

export const regionDef = (structure: string, key: string | null): Region | undefined => REGIONS[structure]?.find((r) => r.key === key);

/** Yüzeydeki noktanın bölgesi (kutu ve nokta aynı uzayda). */
export function regionAt(structure: string, box: Box3, p: Vector3): string | null {
  const list = REGIONS[structure];
  if (!list) return null;
  const f = (v: number, a: number, b: number) => (b > a ? (v - a) / (b - a) : 0.5);
  const x = f(p.x, box.min.x, box.max.x);
  const y = f(p.y, box.min.y, box.max.y);
  const z = f(p.z, box.min.z, box.max.z);
  return list.find((r) => r.at(x, y, z))?.key ?? null;
}
