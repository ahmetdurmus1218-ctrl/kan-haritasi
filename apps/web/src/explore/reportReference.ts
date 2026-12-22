import { normalizeText, structureById } from '@kh/catalog';
import { extractFindings } from '../lib/imagingFindings';
import { guessRegion } from '../lib/imaging';
import type { Valve } from './HeartCycle';
import { go } from '../state/router';

export type Link = { id: string; line: string; focus?: Valve; part?: string; where?: string; source: string };

// Kapak adı tek başına ("mitral yetmezlik") ya da sıralı ("mitral ve triküspit yetmezlik") geçebilir.
const DEFECT = '(?:kapa|yetmez|yetersiz|darli|stenoz|regurj|kacak|prolaps)';
const LIST = '(?:(?: ve| ile| veya)? (?:mitral|triku?spi[td]|aortik?|pulmoner))*';
const valves: [Valve, RegExp][] = [
  ['mitral', new RegExp(`\\bmitral${LIST} ${DEFECT}`)],
  ['tricuspid', new RegExp(`\\btriku?spi[td]${LIST} ${DEFECT}`)],
  ['aortic-valve', new RegExp(`\\baort(?:ik)?${LIST} ${DEFECT}`)],
  ['pulmonary-valve', new RegExp(`\\bpulmoner${LIST} ${DEFECT}`)],
];
const HEART = /\b(?:kalp|kalbin|kardiyak|kardiyo|ventrikul ejeksiyon|ejeksiyon fraksiyon|sol ventrikul|sag ventrikul|sol atri|sag atri|perikard|miyokard)/;
const AMBIGUOUS = /şüphe|olabilir|değerlendirileme|izlenemedi|olası|belirsiz|kuşku|yorumlanam|olasılı|sınırlı inceleme|yetersiz görüntü|izlenemem|net değil|ekarte|öykü|endikasyon|\?/;
const TITLE = /(?:raporu|rapor|tetkiki|incelemesi)\s*:?$/iu;

interface Hit extends Link {
  abnormal: boolean;
}

function read(line: string, region: string | undefined): Hit | undefined {
  if (line.length > 260 || TITLE.test(line)) return;
  const norm = normalizeText(line);
  const uncertain = AMBIGUOUS.test(line.toLocaleLowerCase('tr-TR'));
  const named = valves.filter(([, re]) => re.test(norm));
  // Konum sözlüğü, görüntüleme bulgularıyla aynıdır; belgenin bölgesi yalnız belirsiz sözcükleri ayırır ("servikal", "sağ lob").
  const own = guessRegion(line);
  const located = [own, region, undefined]
    .map((r) => extractFindings(line, r).find((f) => f.located === 'text' && f.structure))
    .find((f) => !!f);
  const base = { line, source: 'Rapor cümlesi', abnormal: !uncertain && (located?.status === 'abnormal' || (named.length > 0 && !/\b(normal|dogal|olagan)/.test(norm))) };
  if (named.length || HEART.test(norm)) {
    const focus = named.length === 1 && !uncertain ? named[0]![0] : undefined;
    return { id: 'heart', focus, ...base };
  }
  if (!located?.structure || !structureById.has(located.structure)) return;
  return { id: located.structure, part: uncertain ? undefined : located.part, where: located.where, ...base };
}

/** Rapor metninden gösterilecek cümle ve yapı: önce dikkat çeken bulgu, yoksa ilk tanınan cümle. */
export function reference(raw: string): Link | undefined {
  const region = guessRegion(raw);
  const hits = raw
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((line) => read(line, region))
    .filter((x) => !!x);
  const focused = hits.filter((h) => h.focus);
  const pick = hits.find((h) => h.abnormal) ?? focused[0] ?? hits[0];
  if (!pick) return;
  const { abnormal: _, ...link } = pick;
  // Birden çok kapaktan söz eden raporda tek kapak seçilmez.
  return new Set(focused.map((h) => h.focus)).size > 1 ? { ...link, focus: undefined } : link;
}

// Only the unlocked React tree receives the quote. Never put it in URL or history.
export function openReference(link: Link) {
  window.dispatchEvent(new CustomEvent('kh-reference', { detail: link }));
  go({ name: 'atlas', id: link.id });
}
