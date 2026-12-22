import { describe, expect, it } from 'vitest';
import { type LabInput, TESTS, interpret, structureById } from '@kh/catalog';
import { STORY_TOP, plainDeviation, storySummary, storyThemeOf, storyTopics } from '../story';

const lab = (testKey: string, status: 'high' | 'low' | 'normal' | 'unknown', value = 1, refMin?: number, refMax?: number): LabInput => ({ testKey, value, canonical: false, unit: '', status, refMin, refMax });
const topics = (...xs: LabInput[]) => storyTopics(interpret(xs));

describe('Bana anlat: konular', () => {
  it('katalogdaki her test gündelik dille yazılmış bir konuya bağlı', () => {
    expect(TESTS.filter((t) => !storyThemeOf(t.key)).map((t) => t.key)).toEqual([]);
  });

  it('her test her iki yönde anlatılabilir; metinlerde uydurma sayı, teşhis ya da ilaç önerisi yok', () => {
    for (const t of TESTS)
      for (const s of ['high', 'low'] as const) {
        const [x] = topics(lab(t.key, s, s === 'high' ? 200 : 1, 10, 100));
        expect(x, `${t.key} ${s}`).toBeDefined();
        expect(structureById.has(x!.structure), `${t.key}: ${x!.structure}`).toBe(true);
        expect(x!.ask.length).toBeGreaterThanOrEqual(2);
        const all = [x!.title, x!.where, x!.place, x!.meaning, x!.urgentSigns, ...x!.ask].join(' ');
        for (const part of [x!.title, x!.place, x!.meaning, x!.urgentSigns]) expect(part.length, `${t.key} ${s}`).toBeGreaterThan(5);
        // Sorular doktor sayfasına da yazılır: kişinin söylemediği bir bilgiyi (ilaç, hastalık, gebelik) onun ağzından söylemez
        expect(x!.ask.join(' '), `${t.key} ${s}`).not.toMatch(/kullanıyorum|hastayım|hastalığım var|hamileyim|ilacım|gebeyim/i);
        // B12, HbA1c gibi test adları dışında rakam olmamalı: sayılar yalnızca kişinin sonucundan gelir
        expect(all.replace(/B12|HbA1c|\bT[34]\b/g, ''), `${t.key} ${s}`).not.toMatch(/\d/);
        expect(all, `${t.key} ${s}`).not.toMatch(/hastasın|kansersin|sende .* var\b|ilacı(nı)? (başla|bırak|kes)|teşhis edildi|kesinlikle/i);
        expect(all, `${t.key} ${s}`).not.toMatch(/hepatosel|kolestat|parankim|asidoz|alkaloz|anemi\b|hipotiroid|hipertiroid/i);
      }
  });

  it('başlıktaki yön sonuçla çelişmez', () => {
    for (const t of TESTS) {
      expect(topics(lab(t.key, 'low', 1, 10, 100))[0]!.title, t.key).not.toMatch(/yüksek|artmış|fazla/);
      expect(topics(lab(t.key, 'high', 200, 10, 100))[0]!.title, t.key).not.toMatch(/düşük|azalmış|\baz\b/);
    }
  });

  it('aynı organın testleri tek konuda birleşir, acil değer başa geçer', () => {
    const r = topics(lab('alt', 'high', 142, 0, 41), lab('ast', 'high', 90, 0, 40), lab('ggt', 'high', 70, 0, 55), { testKey: 'potassium', value: 6.8, canonical: true, unit: 'mmol/L', status: 'high', refMin: 3.5, refMax: 5.1 });
    expect(r.map((x) => x.id)).toEqual(['tuz', 'karaciger']);
    expect(r[0]!.critical).toBe(true);
    expect(r[1]!.findings.map((x) => x.testKey)).toEqual(['alt', 'ast', 'ggt']);
    expect(STORY_TOP).toBe(3);
  });

  it('aralıktaki ve aralığı olmayan sonuçtan konu çıkmaz; özet hepsini sayar', () => {
    const i = interpret([lab('alt', 'normal', 20, 0, 41), lab('glucose', 'unknown'), lab('tsh', 'high', 9, 0.4, 4)]);
    const t = storyTopics(i);
    expect(t.map((x) => x.id)).toEqual(['tiroid']);
    expect(storySummary(i, t)).toMatchObject({ total: 3, inRange: 1, outOfRange: 1, unknown: 1, headline: 'Konuşmaya değer 1 konu var' });
  });

  it('hiçbir sonuç aralık dışında değilse "normal" ya da "sağlıklı" denmez', () => {
    const i = interpret([lab('alt', 'normal', 20, 0, 41)]);
    expect(storySummary(i, storyTopics(i)).headline).toBe('Okunan değerlerin raporundaki aralıkta');
    expect(storySummary({ findings: [] }, []).headline).not.toMatch(/normal|sağlıklı/i);
  });

  it('hemoglobin düşük, demir düşük: iki bilgi de aynı konuda anlatılır', () => {
    const [x] = topics(lab('hemoglobin', 'low', 11.4, 12, 15.5), lab('ferritin', 'low', 6, 13, 150));
    expect(x!.title).toBe('Kan değerin düşük');
    expect(x!.meaning).toContain('Demirin de düşük');
  });

  it('başta gösterilen sayı başlığın anlattığı sonuçtur; acil değer hep önce', () => {
    const [liver] = topics(lab('bilirubin-direct', 'high', 1.1, 0, 0.3), lab('alt', 'high', 60, 0, 41));
    expect(liver!.title).toBe('Karaciğer enzimlerin yüksek');
    expect(liver!.findings.map((x) => x.testKey)).toEqual(['alt', 'bilirubin-direct']);
    const [blood] = topics(lab('ferritin', 'low', 1, 30, 400), lab('hemoglobin', 'low', 11.8, 12, 15.5));
    expect(blood!.findings[0]!.testKey).toBe('hemoglobin');
    const [thyroid] = topics(lab('tsh', 'high', 9, 0.4, 4), lab('ft4', 'low', 0.5, 0.9, 1.7));
    expect(thyroid!.title).toBe('Tiroidin yavaş çalışıyor olabilir');
    const [salt] = topics(lab('sodium', 'low', 128, 136, 145), { testKey: 'potassium', value: 6.8, canonical: true, unit: 'mmol/L', status: 'high', refMin: 3.5, refMax: 5.1 });
    expect(salt!.findings[0]!.testKey).toBe('potassium');
  });

  it('hormon: gösterilen bez başlıktaki hormonla uyumlu', () => {
    const only = topics(lab('cortisol', 'high', 30, 6, 19))[0]!;
    expect([only.structure, only.where]).toEqual(['adrenals', 'Bunlar böbreküstü bezlerin']);
    expect(only.place).toContain('böbreklerinin üstünde');
    const both = topics(lab('cortisol', 'high', 30, 6, 19), lab('prolactin', 'high', 60, 5, 25))[0]!;
    expect(both.structure).toBe('pituitary');
    expect(both.title).toContain('prolaktin');
  });

  it('karşı cinse özgü organ anlatılmaz', () => {
    const f = (key: string, sex: 'male' | 'female') => storyTopics(interpret([lab(key, 'high', 200, 0, 5)]), sex)[0]!;
    expect(f('bhcg', 'female').structure).toBe('uterus');
    expect(structureById.get(f('bhcg', 'male').structure)?.sex ?? 'male').toBe('male');
    expect(f('bhcg', 'male').where).not.toContain('rahim');
    expect(f('psa', 'male').structure).toBe('prostate');
    expect(structureById.get(f('psa', 'female').structure)?.sex ?? 'female').toBe('female');
  });

  it('sapma gündelik dille', () => {
    expect(plainDeviation({ status: 'high', severity: 'mild', critical: false })).toBe('Sınırın biraz üstünde');
    expect(plainDeviation({ status: 'low', severity: 'marked', critical: false })).toBe('Sınırın epey altında');
    expect(plainDeviation({ status: 'normal', severity: 'normal', critical: false })).toBe('Raporundaki aralıkta');
  });
});
