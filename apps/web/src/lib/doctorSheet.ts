/** "Doktor için tek sayfa": aralık dışı sonuçlar ve sorular; resim (A4, cihazda çizilir) ya da düz metin. */
export interface DoctorSheetData {
  date?: string | undefined;
  lab?: string | undefined;
  sex?: string | undefined;
  rows: { name: string; value: string; range: string; dir: 'high' | 'low'; critical: boolean; check: boolean }[];
  questions: string[];
  /** MR/BT raporu: tablo yerine rapordan alıntılar. */
  quotes?: { where: string; text: string; note?: string }[];
  title?: string;
  foot?: string;
}

export const SHEET_FOOT = 'Kan Haritası ile kişinin kendi raporundan hazırlandı. Teşhis değildir; asıl belge laboratuvar raporudur.';

export function doctorSheetText(d: DoctorSheetData): string {
  const head = [d.date, d.lab, d.sex].filter(Boolean).join(' · ');
  return [
    d.title ?? 'Aralık dışındaki sonuçlarım',
    ...(head ? [head] : []),
    '',
    ...(d.quotes ? (d.quotes.length ? d.quotes.map((q) => `• ${q.where}: “${q.text}”${q.note ? ` (${q.note})` : ''}`) : ['Raporda dikkat çeken bir cümle seçilmedi.']) : d.rows.length ? d.rows.map((r) => `${r.dir === 'high' ? '▲' : '▼'} ${r.name}: ${r.value} (aralık ${r.range})${r.critical ? ' · acil düzey' : ''}${r.check ? ' · okuma şüpheli' : ''}`) : ['Aralık dışında sonuç yok.']),
    ...(d.questions.length ? ['', 'Sormak istediklerim:', ...d.questions.map((q) => `• ${q}`)] : []),
    '',
    d.foot ?? SHEET_FOOT,
  ].join('\n');
}

const W = 1240;
const PAD = 90;

/** Sözcük sınırından satırlara böler; çok uzun tek sözcük olduğu gibi kalır. */
export function wrapLines(text: string, width: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  let line = '';
  for (const w of text.split(/\s+/)) {
    const t = line ? `${line} ${w}` : w;
    if (line && measure(t) > width) {
      out.push(line);
      line = w;
    } else line = t;
  }
  if (line) out.push(line);
  return out;
}

/** Bütün satırlar sığar: içerik A4'ten uzunsa sayfa uzar, hiçbir sonuç kesilmez. */
export async function drawDoctorSheet(d: DoctorSheetData): Promise<Uint8Array<ArrayBuffer>> {
  await document.fonts?.ready;
  const font = (size: number, weight = 400) => `${weight} ${size}px "Inter Variable", system-ui, sans-serif`;
  const cols = [PAD, 640, 930];
  const paint = (c: CanvasRenderingContext2D, draw: boolean): number => {
    let y = PAD + 40;
    const block = (s: string, x: number, width: number, size: number, weight: number, color: string, top = y): number => {
      c.font = font(size, weight);
      const lines = wrapLines(s, width, (t) => c.measureText(t).width);
      if (draw) {
        c.fillStyle = color;
        lines.forEach((l, i) => c.fillText(l, x, top + i * size * 1.35));
      }
      return top + lines.length * size * 1.35;
    };
    const rule = (at: number, color: string) => {
      if (!draw) return;
      c.fillStyle = color;
      c.fillRect(PAD, at, W - PAD * 2, 2);
    };
    y = block(d.title ?? 'Aralık dışındaki sonuçlarım', PAD, W - PAD * 2, 44, 650, '#1d2430') + 6;
    const head = [d.date, d.lab, d.sex].filter(Boolean).join(' · ');
    if (head) y = block(head, PAD, W - PAD * 2, 26, 400, '#566072') + 14;
    if (d.quotes) {
      for (const q of d.quotes) {
        y = block(q.where, PAD, W - PAD * 2, 28, 650, '#1d2430');
        y = block(`“${q.text}”`, PAD, W - PAD * 2, 27, 400, '#1d2430');
        if (q.note) y = block(q.note, PAD, W - PAD * 2, 22, 400, '#8a4b00');
        y -= 10;
        rule(y, '#e3e2dc');
        y += 42;
      }
      if (!d.quotes.length) y = block('Raporda dikkat çeken bir cümle seçilmedi.', PAD, W - PAD * 2, 28, 400, '#1d2430');
    } else if (d.rows.length) {
      (['Test', 'Sonuç', 'Aralık'] as const).forEach((h, i) => block(h, cols[i]!, 260, 22, 500, '#566072'));
      y += 14;
      rule(y, '#b9bdc6');
      y += 40;
      for (const r of d.rows) {
        const a = block(r.name + (r.check ? ' (okuma şüpheli)' : ''), cols[0]!, 520, 27, 400, '#1d2430');
        const b = block(`${r.dir === 'high' ? '▲' : '▼'} ${r.value}${r.critical ? ' (acil düzey)' : ''}`, cols[1]!, 270, 27, 650, r.critical ? '#a3201b' : '#1d2430');
        const e = block(r.range, cols[2]!, W - PAD - cols[2]!, 27, 400, '#1d2430');
        y = Math.max(a, b, e) - 18;
        rule(y, '#e3e2dc');
        y += 40;
      }
    } else y = block('Aralık dışında sonuç yok.', PAD, W - PAD * 2, 28, 400, '#1d2430');
    if (d.questions.length) {
      y = block('Sormak istediklerim', PAD, W - PAD * 2, 34, 650, '#1d2430', y + 34) + 8;
      for (const q of d.questions) y = block(`• ${q}`, PAD, W - PAD * 2, 27, 400, '#1d2430') + 8;
    }
    return block(d.foot ?? SHEET_FOOT, PAD, W - PAD * 2, 21, 400, '#566072', y + 34) + PAD / 2;
  };
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = 10;
  const h = Math.max(1754, Math.ceil(paint(canvas.getContext('2d')!, false)));
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, W, h);
  paint(c, true);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('sheet');
  return new Uint8Array(await blob.arrayBuffer());
}
