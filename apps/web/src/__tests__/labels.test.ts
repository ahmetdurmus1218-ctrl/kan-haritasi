import { Box3, BoxGeometry, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { INTERIORS } from '@kh/analysis';
import { PARTS } from '@kh/catalog';
import { REGIONS, regionAt } from '../anatomy/regions';
import type { ModelPart } from '../anatomy/models';
import { lensRadius } from '../explore/SceneDirector';
import { INSIDE_CONTENT } from '../explore/inside/content';
import type { InsideId } from '../explore/inside/registry';
import { levelView } from '../explore/interiorNav';
import { routesFor } from '../explore/labels/FlowRoutes';
import { rangeBar, resultHeadline } from '../explore/labels/ResultCard';
import { type Dot, leader, placeBox, spaced } from '../explore/labels/layout';
import { insideDistance } from '../explore/labels/scan';
import { formatSize, formatZoom, passText, railIndex, railNodes, sizeOf } from '../explore/labels/scale';
import { MAX_TEXT, UNIT_LAYERS, type LabelText, layerText, objectText, partText, worldText } from '../explore/labels/text';
import { fromBar, segmentAt, timelineOf, toBar } from '../explore/labels/timeline';

/** Yazı tek kısa cümledir: boş değildir, sığar, kesilmiş görünmez. */
function good(t: LabelText | null, at: string) {
  expect(t, at).not.toBeNull();
  expect(t!.name.trim().length, `${at} ad`).toBeGreaterThan(1);
  expect(t!.text.trim().length, `${at} cümle`).toBeGreaterThan(3);
  expect(t!.text.length, `${at}: ${t!.text}`).toBeLessThanOrEqual(MAX_TEXT);
  expect(t!.text, at).not.toMatch(/…|\.\.\.$/);
}

describe('Noktaların yazıları — bütün anatomi', () => {
  it('gerçek modelin her adlandırılmış bölümünün adı ve kısa cümlesi var', () => {
    for (const p of PARTS) if (p.key !== 'other') good(partText(p.structure, p.key), `${p.structure}|${p.key}`);
  });
  it('tek ağlı organların bölgeleri', () => {
    for (const [s, list] of Object.entries(REGIONS)) for (const r of list) good(partText(s, r.key), `${s}|${r.key}`);
  });
  it('doku ve hücre sahnelerindeki her nesne', () => {
    for (const [scene, c] of Object.entries(INSIDE_CONTENT)) for (const k of Object.keys(c!.objects)) good(objectText(scene as InsideId, k), `${scene}|${k}`);
  });
  it('her iç dünyanın duvar katmanları ve içeriği', () => {
    for (const d of INTERIORS) {
      const names = d.wallLayers ?? [];
      for (const { name: n } of names) good(layerText(n), `${d.organId} katman ${n}`);
    }
    for (const list of Object.values(UNIT_LAYERS)) for (const n of list) good(layerText(n), n);
    for (const [s, n] of [['sound', 11], ['light', 11], ['air', 6]] as const) for (let i = 0; i < n; i++) good(worldText(`station:${s}:${i}`), `${s} ${i}`);
    for (const k of ['chamber:0', 'chamber:3', 'valve:1', 'valve:8', 'flow:blood', 'flow:signal', 'pancreas:duct', 'pancreas:islet']) good(worldText(k), k);
  });
});

describe('Noktaların ve açılan yazının yeri', () => {
  const area = { left: 12, top: 120, right: 378, bottom: 560 };
  it('noktalar parmakla ayırt edilecek kadar aralıklı; seçili olan her zaman kalır', () => {
    const dots: Dot[] = Array.from({ length: 40 }, (_, i) => ({ key: `k${i}`, x: 100 + (i % 8) * 14, y: 200 + Math.floor(i / 8) * 14 }));
    const out = spaced(dots, 30, 9, 'k39');
    expect(out.length).toBeLessThanOrEqual(9);
    expect(out.some((d) => d.key === 'k39')).toBe(true);
    out.forEach((a, i) => out.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(30)));
  });
  it('yazı ekranda kalır, noktasını örtmez, boş yer varken organın üstüne gelmez', () => {
    const box = { w: 220, h: 70 };
    // Ekranın ortasında yuvarlak bir organ
    const covered = (x: number, y: number, w: number, h: number) => {
      let n = 0;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if (Math.hypot(x + ((i + 0.5) * w) / 8 - 195, y + ((j + 0.5) * h) / 8 - 310) < 110) n++;
      return n / 64;
    };
    for (let a = 0; a < 12; a++) {
      const dot = { key: 'd', x: 195 + Math.cos(a) * 90, y: 310 + Math.sin(a) * 90 };
      const p = placeBox(dot, box, area, [dot], covered);
      expect(p.x).toBeGreaterThanOrEqual(area.left);
      expect(p.y).toBeGreaterThanOrEqual(area.top);
      expect(p.x + box.w).toBeLessThanOrEqual(area.right);
      expect(p.y + box.h).toBeLessThanOrEqual(area.bottom);
      expect(dot.x > p.x && dot.x < p.x + box.w && dot.y > p.y && dot.y < p.y + box.h).toBe(false);
      expect(covered(p.x, p.y, box.w, box.h)).toBeLessThan(0.15);
      expect(leader(dot, { ...p, ...box })).toContain(`L${dot.x.toFixed(1)} ${dot.y.toFixed(1)}`);
    }
  });
  it('nokta parçanın kenarına değil iç kısmına konur', () => {
    const w = 21;
    const ids = new Array<number>(w * w).fill(0);
    for (let y = 3; y < 18; y++) for (let x = 3; x < 18; x++) ids[y * w + x] = 7;
    const d = insideDistance(ids, w, w);
    expect(d[10 * w + 10]).toBeGreaterThan(d[4 * w + 4]!);
    expect(d[10 * w + 10]).toBe(Math.max(...d));
  });
});

describe('Ölçek rayı ve dalış', () => {
  it('her iç dünyanın her basamağı rayda bir durakta; duraklar büyükten küçüğe', () => {
    for (const d of INTERIORS)
      d.stages.forEach((_, i) => {
        const v = levelView(d, i);
        const nodes = railNodes(v, 0.12);
        const at = `${d.organId}/${i + 1}`;
        expect(nodes.length, at).toBeGreaterThanOrEqual(2);
        nodes.slice(1).forEach((n, k) => expect(n.size, at).toBeLessThan(nodes[k]!.size));
        const r = railIndex(v, nodes);
        expect(nodes[r], at).toBeDefined();
        expect(sizeOf(v, 0.12), at).toBeGreaterThan(0);
        if (v.level === 'cell' || v.level === 'molecule') expect(nodes[r]!.key, at).toBe(v.level);
        for (const dir of ['in', 'out'] as const) expect(passText(null, v, dir).length, at).toBeGreaterThan(20);
      });
  });
  it('boy ve büyütme yazıları', () => {
    expect([1.7, 0.12, 0.004, 1e-4, 2e-5, 1e-8].map(formatSize)).toEqual(['1,7 m', '12 cm', '4 mm', '0,1 mm', '0,02 mm', '10 nm']);
    expect(formatZoom(1.7)).toBe('×1,7');
    expect(formatZoom(6012)).toBe('×6.000');
  });
  it('mercek hiç küçülmeden açılır ve ekranı kaplar', () => {
    let last = -1;
    for (let u = 0; u <= 1.0001; u += 0.01) {
      const r = lensRadius(Math.min(1, u), 2.4);
      expect(r).toBeGreaterThanOrEqual(last - 1e-9);
      last = r;
    }
    expect(lensRadius(0, 2.4)).toBe(0);
    expect(last).toBeCloseTo(2.4, 5);
  });
});

describe('Zaman çubuğu', () => {
  it('bölümler boşluksuz; çubuktaki yer süreçteki yerle karşılıklı', () => {
    for (const id of Object.keys(INSIDE_CONTENT) as InsideId[]) {
      const tl = timelineOf(id);
      if (!tl) continue;
      expect(tl.segments[0]!.from, id).toBe(0);
      expect(tl.segments.at(-1)!.to, id).toBeCloseTo(1, 9);
      tl.segments.forEach((s, i) => {
        if (i) expect(s.from, id).toBeCloseTo(tl.segments[i - 1]!.to, 9);
        expect(s.label.length, id).toBeGreaterThan(1);
        expect(s.text, id).not.toMatch(/…/);
      });
      for (let x = 0.01; x < 1; x += 0.07) {
        expect(toBar(tl, fromBar(tl, x)), id).toBeCloseTo(x, 5);
        expect(segmentAt(tl, fromBar(tl, x)), id).toBe(Math.floor(x * tl.segments.length));
      }
    }
    expect(timelineOf('kalpkasi')!.segments.map((s) => s.label)).toEqual(['Uyarı', 'Kalsiyum', 'Kasılma', 'Gevşeme']);
  });
});

describe('Sonuç kartı', () => {
  it('aralık çubuğu değeri doğru yere koyar; aralık yoksa çubuk yok', () => {
    const mid = rangeBar({ value: 50, refMin: 0, refMax: 100 })!;
    expect(mid.at).toBeGreaterThan(mid.from);
    expect(mid.at).toBeLessThan(mid.to);
    const high = rangeBar({ value: 64, refMin: 17, refMax: 43 })!;
    expect(high.at).toBeGreaterThan(high.to);
    expect(high.at).toBeLessThanOrEqual(1);
    const low = rangeBar({ value: 5, refMin: 17, refMax: 43 })!;
    expect(low.at).toBeLessThan(low.from);
    expect(low.at).toBeGreaterThanOrEqual(0);
    expect(rangeBar({ value: 5, refMin: undefined, refMax: undefined } as never)).toBeNull();
  });
  it('başlık tanı koymaz', () => {
    for (const status of ['low', 'high', 'normal', 'unknown'] as const) expect(resultHeadline({ value: 5, refMin: 17, refMax: 43, status, refSource: 'report' } as never)).not.toMatch(/hasta|yetmezlik|tanı/i);
  });
});

describe('Bölge ve akış', () => {
  it('her bölge kendi yerinde bulunur; kutunun her noktası bir bölgeye düşer', () => {
    const box = new Box3(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));
    for (const [s, list] of Object.entries(REGIONS)) {
      const seen = new Set<string | null>();
      for (let x = -0.95; x < 1; x += 0.1) for (let y = -0.95; y < 1; y += 0.1) for (const z of [-0.9, 0, 0.9]) seen.add(regionAt(s, box, new Vector3(x, y, z)));
      expect([...seen].sort(), s).toEqual(list.map((r) => r.key).sort());
    }
    expect(regionAt('liver', box, new Vector3())).toBeNull();
  });
  it('atardamarda kan kalpten uzağa akar', () => {
    const part = (structure: string, label: string, y0: number, y1: number): ModelPart => {
      const geometry = new BoxGeometry(0.02, y1 - y0, 0.02, 2, 24, 2).translate(0, (y0 + y1) / 2, 0);
      geometry.computeBoundingBox();
      return { structure, label, geometry, box: geometry.boundingBox!.clone(), matrix: new Matrix4() } as unknown as ModelPart;
    };
    const parts = [part('heart', 'left-ventricle', 0.45, 0.55), part('aorta', 'descending aorta', 0, 0.4)];
    const [r] = routesFor('aorta', 'descending aorta', parts, 'male');
    expect(r).toBeDefined();
    expect(r!.points[0]!.y).toBeGreaterThan(r!.points.at(-1)!.y);
  });
});

it('tarama testinin organ listesi uygulamayla aynı (tests/e2e/interiors.json)', async () => {
  const { readFileSync } = await import('node:fs');
  const list = JSON.parse(readFileSync(new URL('../../../../tests/e2e/interiors.json', import.meta.url), 'utf8')) as Record<string, number>;
  expect(list).toEqual(Object.fromEntries(INTERIORS.map((d) => [d.organId, d.stages.length])));
});
