import {isTour} from '../explore/organTours';
import { GRAPH, interiorArchetype, type InteriorArchetype } from '@kh/analysis';
import { useState } from 'react';
import { type Interpretation, PROCESSES, type PartDef, type ProcessId, type SystemId, TESTS, formatNumber, partDef, partsOf, structureById, systemById, testByKey } from '@kh/catalog';
import type { TestSeries } from '../lib/useReports';
import type { ImagingStudy } from '../lib/imagingStudies';
import { CATEGORY_LABEL } from '../lib/imaging';
import { formatDate } from '../lib/format';
import { MeasureChip } from '../components/measures';
import { type StructureHighlight, highlightName } from '../anatomy/highlight';
import { CONNECTIONS, FIT_LABEL, ORGANS, insideLinks, insidesOf } from '../anatomy/organs';
import { FINDING_TONE, openFinding } from '../components/findings';
import { isVein, partLabel, partLatin } from '../anatomy/names';
import { adaptedColor, highlightColor } from '../anatomy/palette';
import { type PartElement, elementKey } from '../anatomy/models';
import { ADAPTED_DETAIL, ADAPTED_NOTE, MODEL_SOURCES } from '../anatomy/sources';
import { CriticalBanner, FindingBlock, PatternList, SeverityBar, SeverityChip } from '../components/interpretation';
import { type SimulationMode, go } from '../state/router';
import { interiorForStructure } from '../lib/anatomyNav';
import { StatusPill } from '../components/results';
import { INSIDE, type InsideId } from './inside/registry';
import { SYSTEM_TEXT, inBody, structuresOfSystem, systemColor } from './systems';
import { Caps, EnterButton, Legend, Tabs } from './ui';

export type SeriesMap = Map<string, TestSeries>;

function valueText(s: TestSeries): string {
  const r = s.latest.result;
  const v = r.canonicalValue ?? r.value;
  return `${formatNumber(v, s.test.decimals)} ${r.canonicalValue !== null ? s.test.unit : r.unit}`;
}

function Title({ caps, title, accent, note }: { caps: string; title: string; accent: string; note?: string }) {
  return (
    <header className="mb-5">
      <Caps className="text-fg-faint">
        <span style={{ color: accent }}>●</span> {caps}
      </Caps>
      <h2 className="mt-2 text-[32px] font-light leading-[1.02] tracking-[-0.02em] text-fg lg:text-[44px]">{title}</h2>
      {note && <p className="mt-2 text-xs text-fg-faint">{note}</p>}
    </header>
  );
}

const SCORE_WORD = ['', 'hafif', 'orta', 'belirgin'];

function TestRow({ testKey, series, interp }: { testKey: string; series?: TestSeries; interp?: Interpretation }) {
  const test = testByKey.get(testKey);
  if (!test) return null;
  const f = interp?.findings.find((x) => x.testKey === testKey);
  return (
    <li>
      <button
        type="button"
        onClick={() => go({ name: 'result', key: testKey })}
        className="flex w-full items-center gap-3 border-b border-ink-700/70 py-2.5 text-left transition hover:bg-white/[0.03]"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-fg">{test.nameTr}</span>
          {series ? (
            <span className="text-xs tabular-nums text-fg-muted">{valueText(series)}</span>
          ) : (
            <span className="text-xs text-fg-faint">Sonucun yok</span>
          )}
        </span>
        {f ? <SeverityChip finding={f} /> : series && <StatusPill status={series.latest.result.status} />}
      </button>
    </li>
  );
}

function relatedTests(structure: string): string[] {
  return TESTS.filter((t) => t.structures.includes(structure)).map((t) => t.key);
}

function sortTests(keys: string[], series: SeriesMap): string[] {
  const rank = (k: string) => {
    const st = series.get(k)?.latest.result.status;
    return st === 'high' || st === 'low' ? 0 : st ? 1 : 2;
  };
  return [...new Set(keys)].sort((a, b) => rank(a) - rank(b));
}

/* ---------------------------------------------------------------- Vücut (başlangıç) */

export function BodyIntroPanel({
  highlights,
  series,
  hasReports,
  interp,
  onEnter,
}: {
  highlights: Map<string, StructureHighlight>;
  series: SeriesMap;
  hasReports: boolean;
  interp: Interpretation;
  onEnter: (scene: string, from: string) => void;
}) {
  const marked = [...highlights.entries()].sort((a, b) => b[1].score - a[1].score);
  const hasFindings = interp.findings.length > 0;
  return (
    <div>
      <Title caps="Seviye 1 · Vücut" title="İnsan vücudu" accent="#37d6c4" />
      {hasFindings ? (
        <section className="space-y-4">
          <CriticalBanner critical={interp.critical} />
          <div>
            <Caps className="text-fg-faint">Senin durumun</Caps>
            <p className="mt-2 text-sm leading-relaxed text-fg">{interp.overall.text}</p>
            <div className="mt-3">
              <SeverityBar interp={interp} />
            </div>
          </div>
          {abnormalFindings(interp).length > 0 && (
            <div>
              <Caps className="text-fg-faint">Bulguların ({abnormalFindings(interp).length})</Caps>
              <ul className="mt-2">
                {abnormalFindings(interp).map((f) => (
                  <li key={f.testKey}>
                    <button
                      type="button"
                      onClick={() => go({ name: 'body', focus: f.testKey })}
                      className="flex w-full items-center gap-3 border-b border-ink-700/70 py-2.5 text-left transition hover:bg-white/[0.03]"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-fg">{f.name}</span>
                        <span className="block truncate text-[11px] text-fg-faint">
                          {f.structures.map((sid) => structureById.get(sid)?.nameTr.split(' (')[0]).filter(Boolean).slice(0, 3).join(' · ')}
                          {f.nonSpecific ? ' · tek organa özgü değil' : ''}
                        </span>
                      </span>
                      <SeverityChip finding={f} />
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] leading-relaxed text-fg-faint">Bir bulguya dokun: ilgili yapılar vurgulanır, kamera yaklaşır ve açıklaması açılır.</p>
            </div>
          )}
          {interp.patterns.length > 0 && (
            <div>
              <Caps className="text-fg-faint">Birlikte değerlendirme</Caps>
              <div className="mt-2">
                <PatternList patterns={interp.patterns.slice(0, 4)} compact onEnter={onEnter} />
              </div>
              {interp.patterns.length > 4 && (
                <button type="button" className="mt-2 text-xs text-accent underline-offset-4 hover:underline" onClick={() => go({ name: 'results' })}>
                  Tümü ({interp.patterns.length}) → Sonuçlarım
                </button>
              )}
            </div>
          )}
        </section>
      ) : (
        <p className="text-sm leading-relaxed text-fg-muted">
          Döndürmek için sürükle, yakınlaşmak için kaydır veya iki parmakla sıkıştır. Bir organa dokunduğunda kamera ona gider; oradan dokuya, hücreye ve
          süreçlere inebilirsin.
        </p>
      )}
      {marked.length > 0 ? (
        <section className="mt-7">
          <Caps className="text-fg-faint">Sonuçlarına göre işaretli yapılar</Caps>
          <ul className="mt-3">
            {marked.map(([sid, h]) => {
              const s = structureById.get(sid);
              if (!s) return null;
              return (
                <li key={sid}>
                  <button
                    type="button"
                    onClick={() => go({ name: 'body', structure: sid })}
                    className="flex w-full items-center gap-3 border-b border-ink-700/70 py-2.5 text-left transition hover:bg-white/[0.03]"
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: highlightColor(h.status, h.score) }} />
                    <span className="flex-1 text-sm">{s.nameTr}</span>
                    <span className="truncate text-xs text-fg-faint">
                      {h.tests
                        .map((t) => `${highlightName(t)} ${t.status === 'high' ? '▲' : t.status === 'low' ? '▼' : ''}`)
                        .slice(0, 2)
                        .join(' · ')}
                    </span>
                    <span className="w-14 shrink-0 text-right text-[11px]" style={{ color: highlightColor(h.status, h.score) }}>
                      {SCORE_WORD[Math.min(3, Math.round(h.score))]}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-4">
            <Legend />
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-fg-faint">
            Renk, bir sonucun hangi yapı ve süreçlerle ilişkili olduğunu gösterir. O yapıda bir sorun bulunduğu anlamına gelmez.
          </p>
        </section>
      ) : (
        <p className="mt-6 text-sm text-fg-faint">
          {hasReports ? 'Onaylı sonuçlarının tamamı rapordaki aralık içinde; işaretli yapı yok.' : 'Rapor yükleyip sonuçları onayladığında ilgili yapılar burada işaretlenir.'}
          {series.size === 0 && !hasReports && (
            <button type="button" className="mt-3 block text-accent underline-offset-4 hover:underline" onClick={() => go({ name: 'add' })}>
              Rapor yükle
            </button>
          )}
        </p>
      )}
      {hasFindings && (
        <p className="mt-6 text-xs leading-relaxed text-fg-faint">
          Döndürmek için sürükle, yakınlaşmak için kaydır. Bir organa dokunduğunda kamera ona gider; organ panelinde o yapıyla ilgili sonuçlarının yorumu
          görünür.
        </p>
      )}
      <p className="mt-8 text-[11px] leading-relaxed text-fg-faint">
        Modeller: HuBMAP İnsan Referans Atlası (CC BY 4.0) ve BodyParts3D (DBCLS, CC BY-SA 2.1 JP); erkek ve kadın referans vücutları. Senin vücudunun
        taraması değildir. Temel modelde tiroid, kulak, kol-bacak damarları ve periferik sinirler şematiktir; isteğe bağlı anatomi paketleri (Z-Anatomy, CC BY-SA
        4.0) kurulunca gerçek modelleri ve tek tek kaslar, eklemler, lenf düğümleri gelir. Kadında erkek referansından uyarlanan yapılar ayrı renkle işaretlidir.{' '}
        <button type="button" className="underline underline-offset-2 hover:text-fg-muted" onClick={() => go({ name: 'privacy' })}>
          Anatomi paketleri
        </button>
        {' · '}
        <button type="button" className="underline underline-offset-2 hover:text-fg-muted" onClick={() => go({ name: 'coverage' })}>
          Kapsam raporu
        </button>
      </p>
    </div>
  );
}

/* ---------------------------------------------------------------- Sistem */

export function SystemPanel({
  system,
  body,
  highlights,
  series,
  interp,
  onEnter,
}: {
  system: SystemId;
  body: 'male' | 'female';
  highlights: Map<string, StructureHighlight>;
  series: SeriesMap;
  interp: Interpretation;
  onEnter: (scene: string, from: string) => void;
}) {
  const accent = systemColor(system);
  const summary = interp.systems.find((x) => x.system === system);
  const structures = structuresOfSystem(system, body);
  const tests = sortTests(
    TESTS.filter((t) => t.systems.includes(system)).map((t) => t.key),
    series,
  ).filter((k) => series.has(k));
  return (
    <div>
      <Title caps="Seviye 2 · Sistem" title={systemById.get(system)?.nameTr ?? system} accent={accent} />
      {summary && (
        <section className="mb-6 space-y-3">
          <Caps className="text-fg-faint">Senin sonuçların</Caps>
          <p className="text-sm leading-relaxed text-fg">{summary.text}</p>
          <PatternList patterns={summary.patterns} compact onEnter={onEnter} />
        </section>
      )}
      <p className="text-sm leading-relaxed text-fg-muted">{SYSTEM_TEXT[system]}</p>
      <section className="mt-7">
        <Caps className="text-fg-faint">Yapılar</Caps>
        <ul className="mt-2">
          {structures.map((sid) => {
            const s = structureById.get(sid);
            const h = highlights.get(sid);
            return (
              <li key={sid}>
                <button
                  type="button"
                  onClick={() => go({ name: 'body', structure: sid })}
                  className="flex w-full items-center gap-3 border-b border-ink-700/70 py-2.5 text-left text-sm transition hover:bg-white/[0.03]"
                >
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: h ? highlightColor(h.status, h.score) : 'transparent', border: h ? 'none' : `1px solid ${accent}` }} />
                  <span className="flex-1">{s?.nameTr ?? sid}</span>
                  {(s?.schematic || s?.approximate) && <Caps className="text-[9px] text-fg-faint">Şematik</Caps>}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      {tests.length > 0 && (
        <section className="mt-7">
          <Caps className="text-fg-faint">Bu sistemle ilişkili sonuçların</Caps>
          <ul className="mt-2">
            {tests.map((k) => (
              <TestRow key={k} testKey={k} series={series.get(k)} interp={interp} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- Organ */

export type OrganTab = 'mine' | 'anatomy' | 'labs' | 'processes';

export interface VesselPart {
  /** Grubun ilk parçası (seçim anahtarı). */
  id: string;
  /** Aynı ada sahip tüm parçalar (ör. alt ana toplardamarın iki bölümü). */
  ids: string[];
  label: string;
  /** Kaynak (HRA) adı ya da bölüm anahtarı. */
  raw: string;
  vein: boolean;
  latin?: string;
  /** Organ bölümü tanımı (damarlarda yok). */
  def?: PartDef;
  /** Tek yapı (ör. tek kemik): kaynaktaki kimlik ve adlar. */
  element?: PartElement;
  /** Tek yapının ait olduğu bölüm adı (ör. "Sol el kemikleri"). */
  group?: string;
  /** Tek yapının rota anahtarı (#/vucut/yapi/<yapı>/<anahtar>). */
  key?: string;
  source?: string | null;
  adapted?: boolean;
}

/** Organ panelinde: bu bölgenin görüntülemeleri ve raporlarının sonucu; dokununca belge açılır. */
function ImagingBlock({ studies, accent, structure }: { studies: ImagingStudy[]; accent: string; structure: string }) {
  return (
    <section className="mb-6 space-y-2" aria-label="Görüntülemelerin">
      <Caps className="text-fg-faint">Görüntülemelerin ({studies.length})</Caps>
      {studies.slice(0, 4).map((st) => {
        const conclusion = st.conclusion ?? st.linked?.conclusion;
        const own = st.findings.filter((f) => f.structure === structure && (f.status === 'abnormal' || f.status === 'uncertain'));
        return (
          <div key={st.key} className="rounded-xl border" style={{ borderColor: `${accent}66` }}>
            <button type="button" onClick={() => go({ name: 'document', id: st.head.id })} className="kh-holo-btn block w-full rounded-xl px-3 py-2.5 text-left transition">
            <span className="block text-sm text-fg">
              {CATEGORY_LABEL[st.category]} · {formatDate(st.date)}
              {st.files.length > 1 ? ` · ${st.files.length} kesit` : ''}
            </span>
            <span className="mt-0.5 line-clamp-2 block text-xs leading-snug text-fg-muted">
              {conclusion ? `Sonuç: ${conclusion}` : 'Rapor metni yok · görüntüyü açmak için dokun'}
            </span>
            {st.note?.analysis && (
              <span className="mt-1 block text-[11px] text-fg-muted">Görüntü analizi ({st.note.analysis.status === 'UNAVAILABLE' ? 'bu tür için yok' : 'kısmi'}): {st.note.analysis.summary}</span>
            )}
            {st.measures.some((m) => m.def.structure === structure) && (
              <span className="mt-1.5 flex flex-wrap gap-1">
                {st.measures
                  .filter((m) => m.def.structure === structure)
                  .map((m, i) => (
                    <MeasureChip key={`${m.def.key}-${m.site ?? ''}-${i}`} m={m} />
                  ))}
              </span>
            )}
            </button>
            {own.length > 0 && (
              <ul className="space-y-1 border-t border-ink-700/60 px-3 py-2" aria-label="Bu yapıyla ilgili rapor bulguları">
                {own.slice(0, 4).map((f, i) => (
                  <li key={i}>
                    <button type="button" onClick={() => openFinding(f)} className="flex w-full items-center gap-1.5 text-left text-[12px] text-fg hover:underline">
                      <span className={`shrink-0 rounded-full border px-1.5 text-[10px] ${FINDING_TONE[f.status].cls}`}>{FINDING_TONE[f.status].label}</span>
                      <span className="truncate">{f.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
      {studies.length > 4 && <p className="text-[11px] text-fg-faint">+{studies.length - 4} görüntüleme daha · Sonuçlar ekranında</p>}
      <p className="text-[11px] leading-relaxed text-fg-faint">
        Model normal anatomiyi gösterir. Rapor bulgusuna dokununca ilgili bölüm açılır; bulgunun kendisi modelde çizilmez.
      </p>
    </section>
  );
}

/** "İçine gir" düğmesinin altındaki kısa açıklama: organın kalıbına göre içeride ne görüleceği. */
const INTERIOR_HINT: Record<InteriorArchetype, string> = {
  hollow: 'lümen, içerik, hareket ve işlev',
  solid: 'parankim, fonksiyonel bölgeler ve süreçler',
  vascular: 'damarın içi ve kan akışı',
  chamber: 'odacıklar, kanın yolu ve kapaklar',
  airway: 'hava yolu, hava akışı ve gaz değişimi',
  sensory: 'uyaranın yolu ve algılayıcı hücreler',
};

/** "Temelde nasıl çalışır" / "Sonucuma göre" düğme çifti (organ panelinde ve bulutta aynı dil). */
export function HowItWorks({ accent, hasMine, onEnter, imaging }: { accent: string; hasMine: boolean; onEnter: (mode: SimulationMode) => void; imaging?: ImagingStudy }) {
  // Tahlil sonucu yok ama bu bölgenin görüntülemesi varsa "Sonucuma göre" o görüntülemeyi açar.
  const viaImaging = !hasMine && !!imaging;
  return (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={() => onEnter('temel')} className="kh-holo-btn rounded-2xl border px-3 py-2.5 text-left text-fg transition" style={{ borderColor: `${accent}88` }}>
        <span className="block text-sm">◎ Temelde nasıl çalışır</span>
        <span className="mt-0.5 block text-[11px] text-fg-faint">süreç · tipik değerlerle</span>
      </button>
      <button
        type="button"
        onClick={() => (viaImaging ? go({ name: 'document', id: imaging!.head.id }) : onEnter('benim'))}
        disabled={!hasMine && !viaImaging}
        className="kh-holo-btn rounded-2xl border border-ink-600 px-3 py-2.5 text-left text-fg transition disabled:cursor-not-allowed disabled:opacity-40"
      >
        <span className="block text-sm">◉ Sonucuma göre</span>
        <span className="mt-0.5 block text-[11px] text-fg-faint">
          {hasMine ? 'senin değerlerinle' : viaImaging ? `${CATEGORY_LABEL[imaging!.category]} · görüntünle` : 'ilişkili sonucun yok'}
        </span>
      </button>
    </div>
  );
}

export function OrganPanel({
  structure,
  body,
  onSwitchBody,
  schematicLeft = true,
  highlights,
  series,
  vessels,
  selectedPart,
  onSelectPart,
  onEnter,
  onEnterScene,
  interp,
  initialTab,
  imaging = [],
}: {
  structure: string;
  body: 'male' | 'female';
  onSwitchBody: (b: 'male' | 'female') => void;
  /** Sahnede bu yapının hâlâ şematik parçası var mı (paket bir kısmının yerini almış olabilir)? */
  schematicLeft?: boolean;
  highlights: Map<string, StructureHighlight>;
  series: SeriesMap;
  vessels: VesselPart[];
  selectedPart: string | null;
  onSelectPart: (id: string | null) => void;
  onEnter: (scene: InsideId, mode?: SimulationMode) => void;
  onEnterScene: (scene: string, from: string) => void;
  interp: Interpretation;
  initialTab?: OrganTab;
  /** Bu yapının bölgesine ait görüntüleme çalışmaları (MR, BT, röntgen…). */
  imaging?: ImagingStudy[];
}) {
  const mineFindings = interp.findings.filter((f) => f.structures.includes(structure));
  const minePatterns = interp.patterns.filter((p) => p.structures.includes(structure));
  // Seçim yapılmadıkça: sonucu varsa "Sonuçların", yoksa "Anatomi" (sonuçlar sonradan yüklenebilir).
  const [picked, setTab] = useState<OrganTab | null>(initialTab ?? null);
  const tab: OrganTab = picked ?? (mineFindings.length || minePatterns.length ? 'mine' : 'anatomy');
  const s = structureById.get(structure);
  const info = ORGANS[structure];
  const system = s?.systems[0];
  const accent = systemColor(system);
  const h = highlights.get(structure);
  const tests = sortTests(relatedTests(structure), series);
  const processes = [...new Set([...(s?.processes ?? []), ...tests.flatMap((k) => testByKey.get(k)?.processes ?? [])])] as ProcessId[];
  const part = vessels.find((v) => v.id === selectedPart);
  const links = insideLinks(structure);
  const insides = links.map((l) => l.id);
  // "İçine gir" organın (ya da seçili bölümün) kendi iç dünyasını açar; doku/hücre sahneleri "Daha derine in"dir.
  const interior = interiorForStructure(structure, part?.def?.key);
  // Kalp de 'cardio' dosyasında ama damar değil; bölümleri (odacıklar, kapaklar) damar gibi etiketlenmez.
  const isVessel = s?.drill === 'vessel' || (s?.asset === 'cardio' && structure !== 'heart');
  const connections = (CONNECTIONS[structure] ?? []).filter((c) => structureById.has(c));
  const absent = !inBody(structure, body);
  const fromPack = vessels.some((v) => v.source === 'za');
  const hasMine = mineFindings.length > 0;

  if (!s) return <p className="text-sm text-fg-muted">Bilinmeyen yapı.</p>;

  return (
    <div>
      <Title
        caps={`${part ? 'Seviye 4 · Bölüm' : 'Seviye 3 · Organ'} · ${systemById.get(system!)?.nameTr ?? ''}`}
        title={part ? part.label : s.nameTr}
        accent={accent}
        note={
          part
            ? [part.latin, part.group, `${s.nameTr}${isVessel && !part.def ? ` · ${part.vein ? 'toplardamar' : 'atardamar'}` : ''}`].filter(Boolean).join(' · ')
            : [
                s.latin,
                fromPack
                  ? s.schematic && schematicLeft
                    ? 'Anatomi paketi modeli (Z-Anatomy); paketin kapsamadığı kısımlar şematik.'
                    : 'Ayrıntılı model: anatomi paketi (Z-Anatomy).'
                  : s.asset === 'pack'
                    ? 'Bu yapının modeli isteğe bağlı bir anatomi paketiyle gelir; paket kurulu değil ya da kapalı.'
                    : s.schematic
                      ? 'ŞEMATİK: temel modelin kaynaklarında yok; konumu basit şekillerle gösteriliyor (anatomi paketiyle gerçek model gelir).'
                      : s.approximate
                        ? 'ŞEMATİK: yolları kemiklere göre yaklaşık çizildi (anatomi paketiyle gerçek model gelir).'
                        : '',
              ]
                .filter(Boolean)
                .join(' · ')
        }
      />

      {absent && (
        <div className="mb-5 rounded-xl border border-ink-600 p-3 text-sm text-fg-muted">
          Bu yapı {body === 'female' ? 'kadın' : 'erkek'} vücudunda yok.{' '}
          <button type="button" className="text-accent underline-offset-4 hover:underline" onClick={() => onSwitchBody(s.sex === 'female' ? 'female' : 'male')}>
            {s.sex === 'female' ? 'Kadın' : 'Erkek'} vücuduna geç
          </button>
        </div>
      )}

      {h && (
        <div className="mb-4 flex items-start gap-2.5 text-sm">
          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: highlightColor(h.status, h.score), boxShadow: `0 0 8px ${highlightColor(h.status, h.score)}` }} />
          <p className="text-fg-muted">
            <span className="text-fg">{h.tests.map((t) => `${highlightName(t)} ${t.status === 'high' ? '▲' : t.status === 'low' ? '▼' : ''}`).join(', ')}</span> ·{' '}
            {h.tests.some((t) => !t.key.startsWith('img-find:') && !t.key.startsWith('img-review:')) ? `${SCORE_WORD[Math.min(3, Math.round(h.score))]} sapma. ` : ''}
            {h.tests.some((t) => t.key.startsWith('img:'))
              ? 'Görüntüleme ölçümü genel referans dışında; tek başına tanı değildir, önemini hekim değerlendirir.'
              : h.tests.some((t) => t.key.startsWith('img-find:'))
                ? 'Görüntüleme raporunda bu yapıyla ilgili bir bulgu yazıyor; ayrıntısı aşağıda. Önemini hekim değerlendirir.'
                : h.tests.some((t) => t.key.startsWith('img-review:'))
                ? 'Görüntünün otomatik incelemesinde sağ-sol farkı işaretlendi; tanı değildir, görüntüyü hekim değerlendirir.'
              : 'İlişkili süreçleri gösterir; yapıda sorun olduğu anlamına gelmez.'}
          </p>
        </div>
      )}

      {!part && imaging.length > 0 && <ImagingBlock studies={imaging} accent={accent} structure={structure} />}

      {/* 3B ↔ organ sayfası: bu yapının normal anatomisi, senin verilerin ve gerçek görüntülerin */}
      <button
        type="button"
        onClick={() => go({ name: 'organ', id: GRAPH.nodeForStructure(structure, part?.def?.key)?.id ?? structure, view: imaging.length ? 'benim' : 'normal' })}
        className="kh-holo-btn mb-6 block w-full rounded-xl border px-3 py-2.5 text-left text-sm transition"
        style={{ borderColor: `${accent}66` }}
      >
        <span className="block text-fg">Organ sayfası · Normal / Benim durumum →</span>
        <span className="block text-xs text-fg-muted">Normal işleyiş, tahlillerin, raporların ve görüntülerinden çıkan gözlemler kaynaklarıyla birlikte.</span>
      </button>

      {!part && interior && (
        <div className="mb-4 space-y-1.5">
          <EnterButton accent={accent} label={`İçine gir · ${interior.name}`} onClick={() => go(isTour(interior.organId)?{name:'atlas',id:interior.organId,step:1}:{ name: 'interior', id: interior.organId })} />
          <p className="text-[11px] leading-relaxed text-fg-faint">Organın kendi iç dünyası: {INTERIOR_HINT[interiorArchetype(interior)]}. Eğitimsel · Temsili anatomi.</p>
        </div>
      )}

      {!part && insides[0] && (
        <div className="mb-6 space-y-2">
          <Caps className="block text-[10px] text-fg-faint">Daha derine in · doku, hücre ve süreç</Caps>
          <HowItWorks accent={accent} hasMine={hasMine} imaging={imaging[0]} onEnter={(mode) => onEnter(insides[0]!, mode)} />
          <div className="flex flex-wrap gap-1.5 pt-1">
            {links.map(({ id, fit }) => (
              <button
                key={id}
                type="button"
                onClick={() => onEnter(id)}
                className="flex items-center gap-1.5 rounded-full border border-ink-600 px-3 py-1.5 text-xs text-fg-muted transition hover:border-ink-500 hover:text-fg"
                title={`${INSIDE[id].kind === 'atlas' ? 'Doku atlası (şematik katmanlar)' : 'Süreç simülasyonu'} · ${FIT_LABEL[fit]}`}
              >
                <span style={{ color: accent }}>↘</span> {INSIDE[id].title}
                {(fit === 'related' || INSIDE[id].kind === 'atlas') && (
                  <span className="text-[10px] text-fg-faint">
                    · {[INSIDE[id].kind === 'atlas' ? 'atlas' : '', fit === 'related' ? FIT_LABEL.related : ''].filter(Boolean).join(' · ')}
                  </span>
                )}
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-fg-faint">
            {links[0]?.fit === 'related'
              ? `Bu yapının kendi dokusu henüz modellenmedi; ${INSIDE[links[0].id].title.toLocaleLowerCase('tr')} ilişkili bir dokudur.`
              : links.some((l) => INSIDE[l.id].kind === 'atlas')
                ? 'Atlas: katman ve hücre tipleri şematiktir, süreçler basit animasyon ve metinle anlatılır. Simülasyon: süreçler sonuçlarına göre canlandırılır.'
                : links[0]?.fit === 'shared'
                  ? 'Bu doku tipi birkaç yapıda ortaktır; sahne onu genel olarak gösterir.'
                  : 'Süreçler sonuçlarına göre canlandırılır; temsili bir simülasyondur.'}
          </p>
        </div>
      )}

      {part ? (
        <div className="space-y-4 text-sm leading-relaxed text-fg-muted">
          <p>
            {part.element
              ? `${part.label}: ${s.nameTr.toLocaleLowerCase('tr')} sistemindeki tek bir yapı; modelde ayrı bir parça olarak seçilebilir, gizlenebilir ve kesitle incelenebilir.`
              : part.def?.info ??
              (isVessel
                ? part.vein
                  ? 'Toplardamarlar kanı dokulardan kalbe geri taşır; duvarları atardamarlardan incedir.'
                  : 'Atardamarlar kanı kalpten dokulara taşır; duvarları kalın ve esnektir.'
                : `${part.label}: ${s.nameTr.toLocaleLowerCase('tr')} yapısının bu bölümü.`)}
          </p>
          {isVessel && !part.def && !part.element && <p className="text-xs text-fg-faint">Kaynak adı: {part.raw}</p>}
          <ElementSource part={part} />
          {interior && <EnterButton accent={accent} label={`İçine gir · ${interior.name}`} onClick={() => go(isTour(interior.organId)?{name:'atlas',id:interior.organId,step:1}:{ name: 'interior', id: interior.organId })} />}
          {insides[0] && (
            <button type="button" className="text-xs text-accent underline-offset-4 hover:underline" onClick={() => onEnter(insides[0]!)}>
              Daha derine in · {INSIDE[insides[0]].title}
            </button>
          )}
          <button type="button" className="text-xs text-accent underline-offset-4 hover:underline" onClick={() => onSelectPart(null)}>
            ← {s.nameTr}
          </button>
        </div>
      ) : (
        <>
          <Tabs<OrganTab>
            accent={accent}
            value={tab}
            onChange={setTab}
            tabs={[
              ['mine', 'Sonuçların'],
              ['anatomy', 'Anatomi'],
              ['labs', 'Tahliller'],
              ['processes', 'Süreçler'],
            ]}
          />
          <div className="pt-5" role="tabpanel">
            {tab === 'mine' && <MinePanel findings={mineFindings} patterns={minePatterns} tests={tests} series={series} interp={interp} onEnter={onEnterScene} />}
            {tab === 'anatomy' && (
              <div className="space-y-4 text-sm leading-relaxed text-fg-muted">
                <p>{info?.location ?? s.blurb}</p>
                {info?.function && <p>{info.function}</p>}
                {vessels.some((v) => v.adapted) && (
                  <p className="rounded-xl border border-ink-600 p-3 text-xs leading-relaxed">
                    <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: adaptedColor('#ddd5c4') }} />
                    <span className="text-fg">
                      {vessels.every((v) => v.adapted) ? 'Bu yapının tüm parçaları' : `${vessels.filter((v) => v.adapted).length} parça`} {ADAPTED_NOTE.toLocaleLowerCase('tr')}
                    </span>{' '}
                    (mora kaydırılmış renk). <span className="text-fg-muted">{ADAPTED_DETAIL}</span>
                  </p>
                )}
                {vessels.length > 0 ? (
                  <div>
                    <Caps className="text-fg-faint">
                      {isVessel ? 'Modeldeki damarlar' : vessels.some((v) => v.element) ? 'Modeldeki tek tek yapılar' : 'Modeldeki bölümler'} ({vessels.length}) · seçmek için dokun
                    </Caps>
                    <ul className="mt-2 max-h-72 overflow-y-auto pr-1">
                      {vessels.map((v) => (
                        <li key={v.id}>
                          <button
                            type="button"
                            onClick={() => onSelectPart(v.id)}
                            className="flex w-full items-center gap-2.5 border-b border-ink-700/60 py-2 text-left text-[13px] text-fg transition hover:bg-white/[0.03]"
                          >
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: isVessel && !v.def ? (v.vein ? '#4a6fd6' : '#d4454f') : accent }} />
                            <span className="min-w-0 flex-1 truncate">{v.label}</span>
                            {v.adapted && <span className="shrink-0 rounded border border-ink-600 px-1 text-[9.5px] text-fg-faint" title={ADAPTED_NOTE}>uyarlandı</span>}
                            {v.latin && <span className="max-w-[45%] truncate font-mono text-[10.5px] italic text-fg-faint">{v.latin}</span>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  info?.anatomy && (
                    <ul className="space-y-1">
                      {info.anatomy.map((a) => (
                        <li key={a} className="flex gap-2">
                          <span style={{ color: accent }}>—</span>
                          {a}
                        </li>
                      ))}
                    </ul>
                  )
                )}
                {connections.length > 0 && (
                  <div>
                    <Caps className="text-fg-faint">Bağlantılı yapılar</Caps>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {connections.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => go({ name: 'body', structure: c })}
                          className="rounded-full border border-ink-600 px-2.5 py-1 text-xs text-fg transition hover:border-ink-500 hover:bg-white/5"
                        >
                          {structureById.get(c)?.nameTr}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {tab === 'labs' && (
              <ul>
                {tests.length === 0 && <li className="text-sm text-fg-faint">Katalogda bu yapıyla ilişkilendirilmiş test yok.</li>}
                {tests.map((k) => (
                  <TestRow key={k} testKey={k} series={series.get(k)} interp={interp} />
                ))}
              </ul>
            )}
            {tab === 'processes' && (
              <ul className="space-y-4">
                {processes.length === 0 && <li className="text-sm text-fg-faint">Bu yapı için tanımlı süreç yok.</li>}
                {processes.map((p) => (
                  <li key={p}>
                    <p className="text-sm text-fg">{PROCESSES[p].nameTr}</p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-fg-muted">{PROCESSES[p].summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function MinePanel({
  findings,
  patterns,
  tests,
  series,
  interp,
  onEnter,
}: {
  findings: Interpretation['findings'];
  patterns: Interpretation['patterns'];
  tests: string[];
  series: SeriesMap;
  interp: Interpretation;
  onEnter: (scene: string, from: string) => void;
}) {
  const off = findings.filter((f) => f.status === 'high' || f.status === 'low' || f.severity === 'borderline');
  const fine = findings.filter((f) => !off.includes(f));
  const missing = tests.filter((k) => !series.has(k));
  if (!findings.length) {
    return (
      <div className="space-y-3 text-sm text-fg-muted">
        <p>Bu yapıyla ilişkili bir sonucun yok.</p>
        {missing.length > 0 && (
          <p className="text-xs text-fg-faint">
            Bu yapıyla ilişkili testler: {missing.map((k) => testByKey.get(k)?.nameTr.split(' (')[0]).slice(0, 8).join(', ')}.
          </p>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-5">
      {patterns.length > 0 && <PatternList patterns={patterns} compact onEnter={onEnter} />}
      {off.length > 0 && (
        <div className="space-y-2.5">
          <Caps className="text-fg-faint">Aralık dışı veya sınırda</Caps>
          {off.map((f) => (
            <FindingBlock key={f.testKey} finding={f} showName />
          ))}
        </div>
      )}
      {fine.length > 0 && (
        <div>
          <Caps className="text-fg-faint">Aralıkta ({fine.length})</Caps>
          <ul className="mt-1">
            {fine.map((f) => (
              <TestRow key={f.testKey} testKey={f.testKey} series={series.get(f.testKey)} interp={interp} />
            ))}
          </ul>
        </div>
      )}
      {missing.length > 0 && (
        <p className="text-xs leading-relaxed text-fg-faint">
          Sonucu olmayan ilişkili testler: {missing.map((k) => testByKey.get(k)?.nameTr.split(' (')[0]).slice(0, 8).join(', ')}
          {missing.length > 8 ? '…' : '.'}
        </p>
      )}
    </div>
  );
}

/** Aralık dışı bulgular: önce kritik, sonra derece, aynı derecede sapmanın büyüklüğü. */
export function abnormalFindings(interp: Interpretation) {
  const w = { marked: 3, moderate: 2, mild: 1, borderline: 0.5, normal: 0, unknown: 0 } as const;
  return interp.findings
    .filter((f) => f.status === 'high' || f.status === 'low')
    .sort(
      (a, b) =>
        Number(b.critical) - Number(a.critical) ||
        w[b.severity] - w[a.severity] ||
        (b.deviation ?? 0) - (a.deviation ?? 0) ||
        a.name.localeCompare(b.name, 'tr'),
    );
}

/* ---------------------------------------------------------------- Tahlil odağı */

/** Test → süreç → yapı → içeri gir yolu (örn. LDL → koroner arterler → damar içi → simülasyon). */
export function explorePath(testKey: string): { structure: string; inside?: InsideId; simulation?: string } | null {
  const test = testByKey.get(testKey);
  if (!test) return null;
  // Hemogram testleri doğrudan kan hücreleri sahnesine (dalak üzerinden) bağlanır.
  const specific = (sid: string) => insidesOf(sid)[0] !== 'hucre';
  const withInside = test.group === 'hemogram' && test.structures.includes('spleen') ? 'spleen' : test.structures.find(specific);
  const structure = withInside ?? test.structures.find((sid) => structureById.get(sid)?.asset) ?? test.structures[0];
  if (!structure) return null;
  // Hemogramda asıl sahne kan hücreleridir (dalak dokusu değil).
  const inside: InsideId | undefined = withInside === 'spleen' && test.group === 'hemogram' ? 'kan' : insidesOf(structure)[0];
  return { structure, inside, simulation: test.simulation };
}

export function TestPanel({ testKey, series, onEnter, interp }: { testKey: string; series: SeriesMap; onEnter: (scene: string, from: string) => void; interp: Interpretation }) {
  const test = testByKey.get(testKey);
  if (!test) return <p className="text-sm text-fg-muted">Bilinmeyen test.</p>;
  const finding = interp.findings.find((f) => f.testKey === testKey);
  // Önce bu testin kendi örüntüsü (ör. CK → kas), sonra testi yalnızca bağlam olarak kullananlar.
  const related = interp.patterns.filter((p) => p.tests.includes(testKey)).sort((a, b) => a.tests.indexOf(testKey) - b.tests.indexOf(testKey));
  const list = abnormalFindings(interp);
  const at = list.findIndex((f) => f.testKey === testKey);
  const s = series.get(testKey);
  const system = test.systems[0];
  const accent = systemColor(system);
  const path = explorePath(testKey);
  const pathInterior = path ? interiorForStructure(path.structure) : undefined;
  return (
    <div>
      {at >= 0 && list.length > 1 && (
        <div className="-mt-1 mb-4 flex items-center justify-between text-xs text-fg-muted">
          <button
            type="button"
            className="rounded-full border border-ink-600 px-2.5 py-1 transition hover:text-fg"
            onClick={() => go({ name: 'body', focus: list[(at - 1 + list.length) % list.length]!.testKey })}
          >
            ‹ Önceki bulgu
          </button>
          <span className="tabular-nums">
            Bulgu {at + 1}/{list.length}
          </span>
          <button
            type="button"
            className="rounded-full border border-ink-600 px-2.5 py-1 transition hover:text-fg"
            onClick={() => go({ name: 'body', focus: list[(at + 1) % list.length]!.testKey })}
          >
            Sonraki bulgu ›
          </button>
        </div>
      )}
      <Title caps="Tahlil · Vücutta göster" title={test.nameTr} accent={accent} />
      {s ? (
        <div className="mb-5 flex items-center gap-3">
          <span className="text-2xl font-light tabular-nums">{valueText(s)}</span>
          <StatusPill status={s.latest.result.status} size="md" />
        </div>
      ) : (
        <p className="mb-5 text-sm text-fg-faint">Bu test için onaylı sonucun yok; ilişkili yapılar gösteriliyor.</p>
      )}
      {finding && (
        <div className="mb-6 space-y-3">
          <FindingBlock finding={finding} />
          <PatternList patterns={related} compact onEnter={onEnter} />
        </div>
      )}

      <Caps className="text-fg-faint">Keşif yolu</Caps>
      <ol className="mt-3 space-y-0">
        <PathStep n={1} label={test.nameTr} sub="Tahlil sonucu (senin verin)" />
        {test.processes.slice(0, 2).map((p, i) => (
          <PathStep key={p} n={2 + i} label={PROCESSES[p].nameTr} sub="Biyolojik süreç (genel bilgi)" />
        ))}
        <li className="border-l border-ink-600 pb-3 pl-4">
          <p className="text-xs text-fg-faint">İlişkili yapılar</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {test.structures.map((sid) => (
              <button
                key={sid}
                type="button"
                onClick={() => go({ name: 'body', structure: sid })}
                className="rounded-full border border-ink-600 px-2.5 py-1 text-xs text-fg transition hover:border-ink-500 hover:bg-white/5"
              >
                {structureById.get(sid)?.nameTr ?? sid}
              </button>
            ))}
          </div>
        </li>
      </ol>

      {path?.inside && (
        <div className="mt-5 space-y-2">
          {path.simulation && (
            <EnterButton accent={accent} label="Eğitimsel simülasyonu başlat" onClick={() => onEnter(path.simulation!, path.structure)} />
          )}
          {pathInterior && <EnterButton accent={accent} label={`İçine gir · ${pathInterior.name}`} onClick={() => go({ name: 'interior', id: pathInterior.organId })} />}
          <EnterButton accent={accent} label={`Daha derine in · ${INSIDE[path.inside].title}`} onClick={() => onEnter(path.inside!, path.structure)} />
        </div>
      )}
      <p className="mt-6 text-[11px] leading-relaxed text-fg-faint">
        Bu eşleştirme, testin genel olarak hangi süreç ve yapılarla ilişkili olduğunu gösterir. Bir tahlil sonucu, vücutta belirli bir noktadaki bir
        bulguyu göstermez.
      </p>
    </div>
  );
}

function PathStep({ n, label, sub }: { n: number; label: string; sub: string }) {
  return (
    <li className="relative border-l border-ink-600 pb-3 pl-4">
      <span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full border border-ink-500 bg-ink-950" aria-hidden="true" />
      <p className="text-sm text-fg">
        <span className="sr-only">{n}. </span>
        {label}
      </p>
      <p className="text-xs text-fg-faint">{sub}</p>
    </li>
  );
}

/**
 * Bir yapının modeldeki bölümleri (organ bölümleri ya da tek tek damarlar); aynı adlılar tek grup.
 * Ayrı mesh olarak gelen tek yapılar (ör. her kemik) kendi satırını alır ve bölümüne göre sıralanır.
 */
export function vesselParts(
  parts: { id: string; structure: string; label: string | null; element?: PartElement | null; source?: string | null; adapted?: boolean }[],
  structure: string,
): VesselPart[] {
  const byLabel = new Map<string, VesselPart>();
  const defs = partsOf(structure);
  for (const p of parts) {
    if (p.structure !== structure || !p.label) continue;
    const label = partLabel(structure, p.label) ?? p.label;
    if (p.element) {
      const el = p.element;
      const key = `${p.label}|${el.id}`;
      const g = byLabel.get(key);
      if (g) g.ids.push(p.id);
      else
        byLabel.set(key, {
          id: p.id,
          ids: [p.id],
          label: elementLabel(el),
          raw: el.en,
          key: elementKey(structure, el.id),
          vein: false,
          latin: el.la ?? (el.tr ? el.en : undefined),
          group: label,
          element: el,
          source: p.source,
          adapted: p.adapted,
          def: partDef(structure, p.label),
        });
      continue;
    }
    const g = byLabel.get(label);
    if (g) g.ids.push(p.id);
    else byLabel.set(label, { id: p.id, ids: [p.id], label, raw: p.label, vein: isVein(p.label), latin: partLatin(structure, p.label), def: partDef(structure, p.label), source: p.source, adapted: p.adapted });
  }
  const order = (v: VesselPart) => (v.def ? defs.indexOf(v.def) : 999);
  return [...byLabel.values()].sort((a, b) => order(a) - order(b) || (a.group ?? '').localeCompare(b.group ?? '', 'tr') || a.label.localeCompare(b.label, 'tr', { numeric: true }));
}

/** Tek yapının görünen adı: Türkçesi varsa o; yoksa kaynak (uluslararası) adı ve tarafı. */
export function elementLabel(el: PartElement): string {
  if (el.tr) return el.tr;
  const side = el.side === 'r' ? ' · sağ' : el.side === 'l' ? ' · sol' : '';
  return `${el.en}${side}`;
}

/** Seçili tek yapının kaynak satırı ve (varsa) uyarlama uyarısı. */
function ElementSource({ part }: { part: VesselPart }) {
  const src = part.source ? MODEL_SOURCES[part.source] : undefined;
  return (
    <div className="space-y-2">
      {part.adapted && (
        <div className="rounded-xl border p-3 text-xs leading-relaxed" style={{ borderColor: `${adaptedColor('#b0a8a0')}88` }}>
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: adaptedColor('#ddd5c4') }} />
          <span className="font-medium text-fg">{ADAPTED_NOTE}.</span> <span className="text-fg-muted">{ADAPTED_DETAIL}</span>
        </div>
      )}
      {(src || part.element) && (
        <p className="text-xs text-fg-faint">
          {part.element && (
            <>
              Kaynaktaki ad: <span className="text-fg-muted">{part.element.en}</span> · kimlik <span className="font-mono">{part.element.id}</span>
              {src ? ' · ' : ''}
            </>
          )}
          {src && (
            <>
              Kaynak: {src.name} ({src.body}) · Lisans: {src.license}
            </>
          )}
        </p>
      )}
    </div>
  );
}
