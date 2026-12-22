import { useEffect, useMemo, useState } from 'react';
import { BufferAttribute, BufferGeometry, Matrix3, Matrix4, Vector3 } from 'three';
import type { ModelPart } from './models';

/**
 * Vücut yaklaşık 1200 ayrı parçadan oluşur (tek tek kemikler, damarlar…). Hepsini ayrı çizmek telefonda
 * geçişleri kastırır. Aynı görünen parçalar (aynı yapı, renk ve yüzey) tek ağda birleştirilip bir kerede
 * çizilir. Tekil ağlar sahnede kalır: dokunma ve etiketler onları kullanır, yalnız kamera onları çizmez.
 */

/** Birleşik ağın çizdiği tekil parçaların katmanı: kamera görmez; ışın (dokunma) ve etiket taraması görür. */
export const MERGED_LAYER = 5;

export interface MergeGroup {
  key: string;
  parts: ModelPart[];
}

/** Aynı görünümlü parçalar; tek parçalık gruplar birleştirilmez. */
export function mergeGroups(parts: ModelPart[], keyOf: (p: ModelPart) => string): MergeGroup[] {
  const by = new Map<string, ModelPart[]>();
  for (const p of parts) {
    const k = keyOf(p);
    const list = by.get(k);
    if (list) list.push(p);
    else by.set(k, [p]);
  }
  return [...by.values()].filter((l) => l.length > 1).map((l) => ({ key: `${l.length}:${l.map((p) => p.id).join(',')}`, parts: l }));
}

/** Parçaları dünya koordinatında tek geometride toplar. Her parçadan sonra durur (yükleme sırasında ekran donmasın). */
export function* mergeSteps(parts: ModelPart[]): Generator<void, BufferGeometry> {
  let verts = 0;
  let idx = 0;
  for (const { geometry: g } of parts) {
    const n = g.getAttribute('position').count;
    verts += n;
    idx += g.index?.count ?? n;
  }
  const pos = new Float32Array(verts * 3);
  const nor = new Int8Array(verts * 4);
  const index = new Uint32Array(idx);
  const v = new Vector3();
  const nm = new Matrix3();
  let vo = 0;
  let io = 0;
  for (const { geometry: g, matrix } of parts) {
    const p = g.getAttribute('position');
    const q = g.getAttribute('normal');
    nm.getNormalMatrix(matrix);
    // Aynalanmış parçada üçgen yönü korunur
    const flip = matrix.determinant() < 0;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(pos, (vo + i) * 3);
      if (!q) continue;
      v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize();
      const o = (vo + i) * 4;
      nor[o] = Math.round(v.x * 127);
      nor[o + 1] = Math.round(v.y * 127);
      nor[o + 2] = Math.round(v.z * 127);
    }
    const n = g.index?.count ?? p.count;
    for (let i = 0; i < n; i++) {
      const k = flip ? i - (i % 3) + (2 - (i % 3)) : i;
      index[io + i] = vo + (g.index ? g.index.getX(k) : k);
    }
    vo += p.count;
    io += n;
    yield;
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(pos, 3));
  out.setAttribute('normal', new BufferAttribute(nor, 4, true));
  out.setIndex(new BufferAttribute(index, 1));
  out.computeBoundingSphere();
  return out;
}

const cache = new Map<string, BufferGeometry>();
export const IDENTITY = new Matrix4();

/** Grupların birleşik geometrileri; boş zamanlarda hazırlanır, hazır olmayanlar listede yoktur. */
export function useMerged(groups: MergeGroup[]): ReadonlyMap<string, BufferGeometry> {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    // En çok parçalı grup önce: çizim sayısını en çok o düşürür
    const todo = groups.filter((g) => !cache.has(g.key)).sort((a, b) => b.parts.length - a.parts.length);
    if (!todo.length) return;
    let timer = 0;
    let job: Generator<void, BufferGeometry> | null = null;
    let shown = performance.now();
    let fresh = false;
    const work = () => {
      const end = performance.now() + 7;
      while (performance.now() < end) {
        const g = todo[0];
        if (!g) {
          setTick((t) => t + 1);
          return;
        }
        job ??= mergeSteps(g.parts);
        const r = job.next();
        if (r.done) {
          cache.set(g.key, r.value);
          todo.shift();
          job = null;
          fresh = true;
        }
      }
      // Hazır olanlar, hepsinin bitmesini beklemeden kullanılır
      if (fresh && performance.now() - shown > 400) {
        shown = performance.now();
        fresh = false;
        setTick((t) => t + 1);
      }
      timer = window.setTimeout(work, 4);
    };
    // Modeller art arda gelir: liste durulunca başlanır
    timer = window.setTimeout(work, 250);
    return () => window.clearTimeout(timer);
  }, [groups]);
  return useMemo(() => {
    void tick;
    const m = new Map<string, BufferGeometry>();
    for (const g of groups) {
      const hit = cache.get(g.key);
      if (hit) m.set(g.key, hit);
    }
    return m;
  }, [groups, tick]);
}
