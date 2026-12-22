import { describe, expect, it } from 'vitest';
import { IMAGING_MEASURES } from '@kh/catalog';
import { extractFindings } from '../lib/imagingFindings';
import { type ImagingTopic, imagingSummary, imagingTopics, sizeInMm, sizeLike } from '../lib/imagingStory';
import type { MeasureResult } from '../lib/imagingMeasurements';
import { hrefFor, parseHash } from '../state/router';
import { REPORT_SENTENCES } from './reportSentences';

const read = (region: string, text: string, abnormal: MeasureResult[] = []) => {
  const findings = extractFindings(`BULGULAR:\n${text}`, region);
  const topics = imagingTopics({ findings, abnormal, region });
  return { findings, topics, summary: imagingSummary(findings, topics) };
};
const only = (region: string, text: string): ImagingTopic => {
  const { topics } = read(region, text);
  expect(topics, text).toHaveLength(1);
  return topics[0]!;
};

describe('rapor cümlesi doğru okunur', () => {
  const CODE = { abnormal: 'A', uncertain: 'U', normal: 'N', 'not-assessed': 'X' } as const;
  it.each(REPORT_SENTENCES.map((x) => [...x] as const))('%s %s: %s', (region, expected, text) => {
    const f = extractFindings(`BULGULAR:\n${text}`, region);
    expect(f.map((x) => (x.unclear ? '?' : CODE[x.status])).join('')).toBe(expected);
  });
  it('tanımadığı cümleye normal demez', () => {
    const { summary, topics } = read('toraks', 'Mediastende varyatif konfigürasyon farklılığı mevcuttur.');
    expect(topics).toHaveLength(0);
    expect(summary.unclear).toHaveLength(1);
    expect(summary.normal).toHaveLength(0);
  });
});

describe('MR/BT konuları', () => {
  it('her konunun adresi açılır, metinleri doludur ve olağan cümleden konu çıkmaz', () => {
    for (const [region, expected, text] of REPORT_SENTENCES) {
      const { topics } = read(region, text);
      if (expected === 'N' || expected === 'X') expect(topics, text).toHaveLength(0);
      for (const t of topics) {
        const route = parseHash(hrefFor({ name: 'story', file: 'son', topic: t.id, step: 2 }));
        expect(route, `${t.id} «${text}»`).toMatchObject({ name: 'story', topic: t.id, step: 2 });
        expect(t.title && t.short && t.meaning && t.where && t.urgentSigns, text).toBeTruthy();
        expect(t.ask.length).toBeGreaterThan(0);
        expect(`${t.title} ${t.meaning}`).not.toMatch(/undefined|\{s\}|\{S\}/);
      }
    }
  });
  it('bir raporda konu kimlikleri tekil kalır', () => {
    for (const region of new Set(REPORT_SENTENCES.map((x) => x[0]))) {
      const { topics } = read(region, REPORT_SENTENCES.filter((x) => x[0] === region).map((x) => x[2]).join('\n'));
      expect(new Set(topics.map((t) => t.id)).size, region).toBe(topics.length);
    }
  });
  it('omur seviyesi, taraf ve lob 3B görünüme taşınır', () => {
    expect(only('lomber', 'L5-S1 düzeyinde sağ parasantral disk hernisi izlendi.').view).toMatchObject({ structure: 'bones', parts: ['spine'], levels: ['L5–S1'] });
    expect(only('toraks', 'Sağ akciğer üst lobda nodül izlenmiştir.').view).toMatchObject({ structure: 'lungs', side: 'right' });
    expect(only('toraks', 'Solda minimal pnömotoraks mevcuttur.')).toMatchObject({ level: 'urgent', view: { structure: 'lungs', side: 'left' } });
  });
  it('modelde olmayan üst çene sinüsü için kemiği gösterir ve bunu söyler', () => {
    const t = only('beyin', 'Sağ maksiller sinüste mukozal kalınlaşma mevcuttur.');
    expect(t.view).toEqual({ structure: 'bones', parts: ['skull'], names: ['üst çene kemiği'], side: 'right' });
    expect(t.place).toMatch(/Modelde ayrı bir parçası olmadığı için/);
  });
  it('acil olan başta; büyüyen nodül randevuyu öne aldırır', () => {
    const { topics, summary } = read('toraks', 'Sağ akciğer üst lobda 8 mm çapında nodül izlenmiştir, önceki tetkike göre boyutunda artış mevcuttur.\nSolda minimal pnömotoraks mevcuttur.');
    expect(topics.map((t) => t.level)).toEqual(['urgent', 'soon']);
    expect(summary.headline).toMatch(/Beklememesi/);
  });
  it('ölçü, yazdığı cümlenin konusunda görünür; organın başka konusunda değil', () => {
    const def = IMAGING_MEASURES.find((d) => d.structure === 'lungs')!;
    const m = { def, value: 8, source: 'report', text: '8 mm çapında nodül', fileId: 'x', status: 'high', range: { max: 6 } } as MeasureResult;
    const { topics } = read('toraks', 'Solda minimal pnömotoraks mevcuttur.\nSağ akciğer üst lobda 8 mm çapında nodül izlenmiştir.', [m]);
    expect(topics.find((t) => t.id.includes('nodul'))!.measures).toHaveLength(1);
    expect(topics.find((t) => t.id.includes('pnomotoraks'))!.measures).toHaveLength(0);
  });
  it('biyopsi ve değerlendirilemeyen bölüm özette ayrı söylenir', () => {
    const { summary } = read('mide', 'Antrumdan biyopsi alındı.\nDuodenum değerlendirilememiştir.');
    expect(summary.biopsy).toBe(true);
    expect(summary.notAssessed).toHaveLength(1);
  });
});

it('ölçü ve günlük karşılığı', () => {
  expect(sizeInMm('12 × 8 mm')).toBe(12);
  expect(sizeInMm('3,5 cm')).toBe(35);
  expect(sizeInMm(undefined)).toBeUndefined();
  expect(sizeLike(8)).toBe('bezelye tanesi');
  expect(sizeLike(400)).toBeUndefined();
});
