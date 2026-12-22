/** Organın üstündeki noktaların seçimi ve açılan yazının yeri (saf; birim testli). */
export interface Dot {
  key: string;
  x: number;
  y: number;
}
export interface LayoutArea {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
/** Dikdörtgenin ne kadarını (0–1) model kaplıyor? */
export type Covered = (x: number, y: number, w: number, h: number) => number;

/** Önem sırasıyla gelen noktalardan, birbirine parmakla ayırt edilemeyecek kadar yakın olanlar bırakılır. */
export function spaced<T extends Dot>(dots: T[], gap: number, max: number, always?: string | null): T[] {
  const out: T[] = [];
  const list = always ? [...dots].sort((a, b) => Number(b.key === always) - Number(a.key === always)) : dots;
  for (const d of list) {
    if (out.length >= max) break;
    if (out.every((o) => Math.hypot(o.x - d.x, o.y - d.y) >= gap)) out.push(d);
  }
  return out;
}

const STEP = 8;
/** Noktanın çevresinde boş kalması gereken pay. */
const CLEAR = 14;

/**
 * Açılan yazı kutusunun yeri: modeli ve öteki noktaları en az örten, kendi noktasına en yakın boşluk. Kendi noktasını
 * hiçbir zaman örtmez.
 */
export function placeBox(dot: Dot, box: { w: number; h: number }, area: LayoutArea, others: Dot[], covered: Covered): { x: number; y: number } {
  const maxX = Math.max(area.left, area.right - box.w);
  const maxY = Math.max(area.top, area.bottom - box.h);
  const reach = Math.hypot(area.right - area.left, area.bottom - area.top) || 1;
  let best = { x: area.left, y: area.top };
  let low = Infinity;
  const axis = (from: number, to: number) => {
    const out: number[] = [];
    for (let v = from; v < to; v += STEP) out.push(v);
    out.push(to);
    return out;
  };
  const hides = (p: Dot, x: number, y: number) => p.x > x - CLEAR && p.x < x + box.w + CLEAR && p.y > y - CLEAR && p.y < y + box.h + CLEAR;
  const ys = axis(area.top, maxY);
  for (const x of axis(area.left, maxX))
    for (const y of ys) {
      const dx = Math.max(x - dot.x, 0, dot.x - (x + box.w));
      const dy = Math.max(y - dot.y, 0, dot.y - (y + box.h));
      let cost = (Math.hypot(dx, dy) / reach) * 1.2 + covered(x, y, box.w, box.h) * 1.5;
      if (hides(dot, x, y)) cost += 50;
      if (cost >= low) continue;
      for (const o of others) if (o.key !== dot.key && hides(o, x, y)) cost += 0.5;
      if (cost < low) {
        low = cost;
        best = { x, y };
      }
    }
  return best;
}

/** Yazıdan noktaya giden çizgi: kutunun noktaya bakan kenarı boyunca uzanır, kenarın noktaya en yakın yerinden iner. */
export function leader(dot: { x: number; y: number }, b: { x: number; y: number; w: number; h: number }): string {
  const f = (v: number) => v.toFixed(1);
  const edge = dot.y > b.y + b.h / 2 ? b.y + b.h : b.y;
  const from = Math.max(b.x + 10, Math.min(b.x + b.w - 10, dot.x));
  return `M${f(b.x + 10)} ${f(edge)}L${f(b.x + b.w - 10)} ${f(edge)}M${f(from)} ${f(edge)}L${f(dot.x)} ${f(dot.y)}`;
}
