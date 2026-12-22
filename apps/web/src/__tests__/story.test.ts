import { describe, expect, it } from 'vitest';
import { doctorSheetText, wrapLines } from '../lib/doctorSheet';
import { hrefFor, parseHash } from '../state/router';

describe('Bana anlat: adresler', () => {
  const file = '3f2b8c1e-5a4d-4b7e-9c1a-2d3e4f5a6b7c';
  it('gidiş dönüş aynı kalır', () => {
    for (const r of [
      { name: 'story' },
      { name: 'story', file },
      { name: 'story', topic: 'kan', step: 2 },
      { name: 'story', file, topic: 'kan', step: 3 },
      { name: 'story', file, topic: 'doktor' },
    ] as const)
      expect(parseHash(hrefFor(r))).toEqual(r);
  });
  it('bozuk adım 1 sayılır', () => {
    expect(parseHash('#/anlat/son/kan/9')).toEqual({ name: 'story', topic: 'kan', step: 1 });
  });
});

describe('Doktor sayfası', () => {
  const row = { name: 'ALT', value: '68 U/L', range: '0 - 41', dir: 'high' as const, critical: false, check: false };
  it('metin: her satır, işaretler ve teşhis olmadığı notu', () => {
    const t = doctorSheetText({ date: '12 Eyl 2026', rows: [row, { ...row, name: 'Potasyum', critical: true, check: true }], questions: ['Karaciğer: Neden?'] });
    expect(t).toContain('▲ ALT: 68 U/L (aralık 0 - 41)');
    expect(t).toContain('acil düzey · okuma şüpheli');
    expect(t).toContain('• Karaciğer: Neden?');
    expect(t).toContain('Teşhis değildir');
  });
  it('sonuç yoksa bunu yazar, boş soru başlığı koymaz', () => {
    const t = doctorSheetText({ rows: [], questions: [] });
    expect(t).toContain('Aralık dışında sonuç yok.');
    expect(t).not.toContain('Sormak istediklerim');
  });
  it('satır bölme hiçbir sözcüğü kaybetmez', () => {
    const text = 'Bu yüksekliğin nedeni ne olabilir, ultrason gerekir mi?';
    const lines = wrapLines(text, 20, (s) => s.length);
    expect(lines.join(' ')).toBe(text);
    expect(lines.every((l) => l.length <= 20)).toBe(true);
  });
});
