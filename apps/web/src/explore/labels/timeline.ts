import type { InsideId } from '../inside/registry';
import { INSIDE_CONTENT } from '../inside/content';
import { firstClause } from './text';

/**
 * Zaman çubuğu: sahnenin anlattığı süreç bölümlere ayrılır, kullanıcı parmağıyla ileri geri kaydırır.
 *   atım   tek bir döngü (kalp atımı, kas seğirmesi): bölüm sınırları sahnedeki evrelerle aynıdır
 *   süreç  sahnenin kendi aşamaları sırayla (ör. süzme → geri emilim)
 */
export interface Segment {
  label: string;
  title: string;
  text: string;
  /** Sahne aşaması (süreç türünde). */
  stage?: number;
  /** Döngüdeki başlangıç ve bitiş (atım türünde; 0–1). */
  from: number;
  to: number;
}
export interface Timeline {
  kind: 'beat' | 'steps';
  segments: Segment[];
  /** Bütün çubuğun oynatma süresi (saniye). */
  duration: number;
  hint: string;
}
/** Süreç türünde bir aşamanın sahne süresi (saniye). */
export const STEP_SECONDS = 6;
/** İskelet kası seğirmesinin sahnedeki süresi (SarcomereScene TWITCH). */
export const TWITCH_SECONDS = 3.2;

const BEATS: Partial<Record<InsideId, { hint: string; segments: Segment[] }>> = {
  kalpkasi: {
    hint: 'Çubuğu kaydır, tek bir atımı kare kare izle.',
    segments: [
      { label: 'Uyarı', title: 'Emir yola çıktı', text: 'Elektrik dalgası hücreden hücreye yayılıyor.', from: 0, to: 0.18 },
      { label: 'Kalsiyum', title: 'Kalsiyum serbest kaldı', text: 'Dalga ulaşınca hücre içinde kalsiyum yükseliyor.', from: 0.18, to: 0.32 },
      { label: 'Kasılma', title: 'Emir geldi, lifler kısalıyor', text: 'Kalsiyum, iplikleri birbirine çektiriyor.', from: 0.32, to: 0.56 },
      { label: 'Gevşeme', title: 'Kalsiyum geri toplanıyor', text: 'Lifler uzuyor, kalp yeniden kanla doluyor.', from: 0.56, to: 1 },
    ],
  },
  sarkomer: {
    hint: 'Çubuğu kaydır, tek bir kasılmayı kare kare izle.',
    segments: [
      { label: 'Uyarı', title: 'Sinirden emir geldi', text: 'Sinir ucu asetilkolin salıyor, kas zarı uyarılıyor.', from: 0, to: 0.17 },
      { label: 'Kalsiyum', title: 'Kalsiyum serbest kaldı', text: 'Elektrik dalgası lif boyunca yayılıp kalsiyum deposunu açıyor.', from: 0.17, to: 0.34 },
      { label: 'Kasılma', title: 'İplikler birbirinin arasına kayıyor', text: 'Miyozin başları aktini çekiyor; iplikler kısalmıyor, kayıyor.', from: 0.34, to: 0.7 },
      { label: 'Gevşeme', title: 'Kas gevşiyor', text: 'Kalsiyum depoya geri pompalanınca iplikler ayrılıyor.', from: 0.7, to: 1 },
    ],
  },
};

const trim = (s: string) => {
  const t = s.replace(/\s*\([^)]*\)/g, '').trim();
  return t || s;
};

/** Sahnenin zaman çubuğu; tek aşamalı sahnede null. */
export function timelineOf(id: InsideId): Timeline | null {
  const beat = BEATS[id];
  if (beat) return { kind: 'beat', segments: beat.segments, duration: 7, hint: beat.hint };
  const st = INSIDE_CONTENT[id]?.stages ?? [];
  if (st.length < 2) return null;
  return {
    kind: 'steps',
    segments: st.map((s, i) => ({ label: trim(s.title), title: s.title, text: firstSentence(s.text), stage: i, from: i / st.length, to: (i + 1) / st.length })),
    duration: st.length * STEP_SECONDS,
    hint: 'Çubuğu kaydır, süreci adım adım izle.',
  };
}

/** İlk tam cümle (nokta ile biten); kısa ilk cümlede yan cümle yerine bütünü. */
export function firstSentence(t: string): string {
  const m = /^(.*?[^0-9A-ZÇĞİÖŞÜ][.!?])(\s|$)/.exec(t.trim());
  return m ? m[1]! : firstClause(t);
}

export function segmentAt(tl: Timeline, pos: number): number {
  const i = tl.segments.findIndex((s) => pos < s.to);
  return i < 0 ? tl.segments.length - 1 : i;
}
/** Çubuktaki yer (bölümler eşit genişlikte) ↔ süreçteki yer (bölümlerin gerçek süreleri). */
export function toBar(tl: Timeline, pos: number): number {
  const i = segmentAt(tl, pos);
  const s = tl.segments[i]!;
  return (i + Math.min(1, Math.max(0, (pos - s.from) / (s.to - s.from)))) / tl.segments.length;
}
export function fromBar(tl: Timeline, bar: number): number {
  const x = Math.min(0.99999, Math.max(0, bar)) * tl.segments.length;
  const i = Math.floor(x);
  const s = tl.segments[i]!;
  return s.from + (s.to - s.from) * (x - i);
}
