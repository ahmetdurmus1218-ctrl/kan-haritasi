/**
 * "Bana anlat": onaylanmış tahlilin tıp bilmeyen birine, sırayla ve sade dille anlatımı.
 *   özet → her konu için 1 Neresi? · 2 Ne demek? · 3 Ne yapmalıyım? → hekim için tek sayfa
 * Metinler `@kh/analysis` story modülünden (kurallı, hazır cümleler), sayılar yalnızca kayıtlı sonuçtan gelir.
 */
import { useMemo, useState } from 'react';
import { CRITICAL_ADVICE, type Finding, type ResultStatus, type Sex, formatNumber, structureById } from '@kh/catalog';
import { STORY_TOP, type StoryTopic, plainDeviation, storySummary, storyTopics } from '@kh/analysis';
import { AlertIcon, ChevronRightIcon, SpinnerIcon } from '../components/icons';
import { AskAndUrgent, Body, NumberLine, StoryShell, Title } from '../components/StoryShell';
import type { StoryView } from '../components/StoryStage';
import { Banner } from '../components/ui';
import type { StructureHighlight } from '../anatomy/highlight';
import { bodyFor } from '../lib/bodyChoice';
import { formatDate } from '../lib/format';
import { interpretSeries, useSex } from '../lib/interpretation';
import { type StoredOther, type StoredResult, needsVerification, unitLabel } from '../lib/reports';
import { type TestSeries, buildOthers, buildSeries, reportDate, useReports } from '../lib/useReports';
import { DoctorSheetView } from '../components/DoctorSheetView';
import { type ImagingStudy, useImagingStudies } from '../lib/imagingStudies';
import { studyTitle } from '../lib/imaging';
import { ImagingStory } from './ImagingStory';
import { type Route, go, hrefFor } from '../state/router';
import { useSetting } from '../state/settings';

type Facts = Map<string, { result: StoredResult; fileId: string }>;

/** Sonuç, raporda yazdığı birimle: "142 U/L". */
const SUP: Record<string, string> = { 3: '³', 6: '⁶', 9: '⁹', 12: '¹²' };
/** Rapordaki yazım; µ ve üslü birimler fotoğraftan çoğu kez bozuk okunduğundan ("Hg/dL", "10^3") tanınan birimin düzgün adıyla. */
const unitText = (r: StoredResult) =>
  r.unitKey && /^(u[gm]|10\^|\/ul)/.test(r.unitKey) ? unitLabel(r.testKey, r.unitKey) : r.unit.replace(/\b10\s?[\^*]\s?(12|3|6|9)/, (_, n: string) => `10${SUP[n]}`);
const shown = (r: StoredResult) => `${r.qualifier ?? ''}${formatNumber(r.value, 6)}${r.unit ? ` ${unitText(r)}` : ''}`;
const limitText = (r: StoredResult) =>
  r.refText ? (
    <>
      {r.refSource === 'catalog' ? 'genel aralık' : 'raporundaki aralık'} <span className="whitespace-nowrap">{r.refText}</span>
    </>
  ) : (
    'raporda aralık yok'
  );

export function StoryPage({ file, topic: topicId, step }: { file?: string | undefined; topic?: string | undefined; step: number }) {
  const { reports, error } = useReports();
  const studies = useImagingStudies();
  const sex = useSex();
  const data = useMemo(() => {
    if (!reports) return null;
    const used = file ? reports.filter((r) => r.fileId === file) : reports;
    const series = buildSeries(used);
    const interp = interpretSeries(series, sex);
    const topics = storyTopics(interp, sex);
    const others = buildOthers(used).map((o) => o.result);
    const facts: Facts = new Map(series.map((s) => [s.test.key, { result: s.latest.result, fileId: s.latest.report.fileId }]));
    const dates = used.map(reportDate).sort();
    return { used, series, interp, topics, others, facts, date: dates[dates.length - 1], lab: file ? used[0]?.labName : undefined };
  }, [reports, file, sex]);

  if (error) return <Notice text="Sonuçların okunamadı. Uygulamayı kilitleyip yeniden açmayı dene." />;
  if (!data || !studies)
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-fg-muted">
        <SpinnerIcon size={16} /> Sonuçların hazırlanıyor…
      </div>
    );
  const study = file ? studies.find((x) => x.head.id === file || x.files.some((f) => f.id === file)) : undefined;
  // Dosyada onaylı tahlil yoksa ve görüntüleme belgesiyse MR/BT anlatımı; tahlil hiç yoksa en yeni okunmuş rapor
  const labs = data.series.length + data.others.length > 0;
  const readable = study ?? (file || labs ? undefined : studies.find((x) => x.findings.length > 0));
  if (!labs && readable) return <ImagingStory key={readable.key} study={readable} topic={topicId} step={step} />;
  if (!data.series.length && !data.others.length) return <Notice text="Anlatılacak onaylı bir sonuç yok. Önce tahlilini yükle ve okunan değerleri onayla." />;
  const topic = data.topics.find((t) => t.id === topicId);
  if (topicId === 'doktor') return <DoctorSheet file={file} data={{ ...data, studies: [] }} sex={sex} />;
  return <Story file={file} data={{ ...data, studies: file ? [] : studies }} topic={topic} step={topic ? step : 0} sex={sex} />;
}

export interface StoryData {
  series: TestSeries[];
  interp: ReturnType<typeof interpretSeries>;
  topics: StoryTopic[];
  others: StoredOther[];
  facts: Facts;
  date: string | undefined;
  lab: string | undefined;
  /** Anlatılabilecek MR/BT gibi raporlar (tüm sonuçların özetinde bağlantı olarak). */
  studies: ImagingStudy[];
}

function Notice({ text }: { text: string }) {
  return (
    <div className="mx-auto flex h-full max-w-md flex-col justify-center gap-4 p-6" data-testid="story-empty">
      <p className="text-lg leading-relaxed">{text}</p>
      <button type="button" className="btn-primary min-h-12" onClick={() => go({ name: 'add' })}>
        Tahlil yükle
      </button>
      <button type="button" className="btn-ghost min-h-12" onClick={() => go({ name: 'home' })}>
        Ana ekran
      </button>
    </div>
  );
}

const highlightOf = (t: StoryTopic): StructureHighlight => {
  const dirs = new Set(t.findings.map((x) => x.status));
  return { status: dirs.size > 1 ? 'mixed' : t.findings[0]!.status === 'low' ? 'low' : 'high', score: 2, tests: t.findings.map((x) => ({ key: x.testKey, status: x.status as ResultStatus, score: 2 })) };
};

function Story({ file, data, topic, step, sex }: { file?: string | undefined; data: StoryData; topic: StoryTopic | undefined; step: number; sex: Sex }) {
  const [bodyPref] = useSetting('bodyModel');
  const { topics } = data;
  const index = topic ? topics.indexOf(topic) : -1;
  const next = topics[index + 1];
  const route = (t?: string, n?: number): Route => ({ name: 'story', ...(file ? { file } : {}), ...(t ? { topic: t, step: n ?? 1 } : {}) });
  const forward = topic ? (step < 3 ? route(topic.id, step + 1) : next ? route(next.id, 1) : route('doktor')) : topics[0] ? route(topics[0].id, 1) : null;
  const backward = topic ? (step > 1 ? route(topic.id, step - 1) : index > 0 ? route(topics[index - 1]!.id, 3) : route()) : null;

  const view = useMemo<StoryView>(() => {
    if (!topic) return { kind: 'all' };
    if (step === 2 && topic.scene) return { kind: 'scene', structure: topic.structure, scene: topic.scene };
    return { kind: 'organ', structure: topic.structure };
  }, [topic, step]);
  const highlights = useMemo(() => new Map((topic ? [topic] : topics.slice(0, STORY_TOP)).map((t) => [t.structure, highlightOf(t)])), [topic, topics]);
  // Kadına/erkeğe özgü organda (rahim, prostat) o vücut; yoksa seçilen vücut
  const special = (topic ? [topic] : topics).map((t) => t.structure).find((s) => structureById.get(s)?.sex);
  const body = bodyFor(special, bodyPref, sex);

  return (
    <StoryShell
      page={topic ? { id: topic.id, label: `${topic.short} · ${index + 1}/${topics.length}` } : { id: '', label: file ? 'Raporunun özeti' : 'Sonuçlarının özeti' }}
      step={step}
      forward={forward}
      backward={backward}
      close={topic ? route() : file ? { name: 'document', id: file } : { name: 'results' }}
      nextLabel={!topic ? 'Bana anlat' : step < 3 ? 'Devam' : next ? `Sonraki konu: ${next.short}` : 'Doktor için sayfa'}
      extra={
        !topic
          ? { label: 'Tüm değerler', route: file ? { name: 'document', id: file } : { name: 'results' } }
          : step === 1
            ? { label: 'Organı keşfet', route: { name: 'body', structure: topic.structure } }
            : step === 3 && next
              ? { label: 'Doktor için sayfa', route: route('doktor') }
              : undefined
      }
      stage={{ view, body, highlights, label: topic ? `3B görüntü: ${topic.structureName}` : '3B insan vücudu; konularla ilgili organlar ışıklı' }}
    >
      {!topic ? <Summary data={data} file={file} /> : step === 1 ? <Where topic={topic} /> : step === 2 ? <Meaning topic={topic} facts={data.facts} /> : <Act topic={topic} />}
    </StoryShell>
  );
}

const mainFact = (t: StoryTopic, facts: Facts) => {
  const x = t.findings[0]!;
  const r = facts.get(x.testKey)?.result;
  const more = t.findings.length - 1;
  return `${x.name} ${r ? shown(r) : ''}${more ? ` ve ${more} değer daha` : ''}`;
};

function Summary({ data, file }: { data: StoryData; file?: string | undefined }) {
  const { topics, others, facts, interp } = data;
  const count = (f: (o: StoredOther) => boolean) => others.filter(f).length;
  const out = others.filter((o) => o.status === 'high' || o.status === 'low');
  const s = storySummary(interp, topics, { inRange: count((o) => o.status === 'normal'), outOfRange: out.length, unknown: count((o) => o.status === 'unknown') });
  const [all, setAll] = useState(false);
  const list = all ? topics : topics.slice(0, STORY_TOP);
  const urgent = interp.critical;
  return (
    <>
      {urgent.length > 0 && (
        <div className="mb-4 flex gap-3 rounded-2xl border border-danger/50 bg-danger/10 p-4" role="alert" data-testid="story-critical">
          <AlertIcon size={22} className="mt-0.5 shrink-0 text-danger" />
          <p className="text-[16px] leading-relaxed" data-say="">
            <b>{urgent.map((x) => x.name).join(', ')}:</b> {CRITICAL_ADVICE}
          </p>
        </div>
      )}
      <Title>{s.headline}</Title>
      <Body>
        {s.total} sonucun {s.inRange} tanesi aralıkta, {s.outOfRange} tanesi aralık dışında{s.unknown ? `, ${s.unknown} tanesinin aralığı yok` : ''}.
        {!topics.length && ' Bu, her şeyin yolunda olduğunu göstermez; yalnızca bu kâğıttaki değerlere bakıldı. Şikâyetin varsa hekimine söyle.'}
      </Body>
      {list.length > 0 && (
        <ul className="mt-3 divide-y divide-ink-700">
          {list.map((t) => (
            <li key={t.id}>
              <a href={hrefFor({ name: 'story', ...(file ? { file } : {}), topic: t.id, step: 1 })} className="flex min-h-[64px] items-center gap-4 py-3" data-testid="story-topic" data-topic={t.id}>
                <i className={`h-3.5 w-3.5 shrink-0 rounded-full ${t.critical ? 'bg-danger' : t.findings[0]!.status === 'low' ? 'bg-low' : 'bg-high'}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] font-semibold leading-snug" data-say="">
                    {t.title}
                  </span>
                  <span className="mt-0.5 block text-[15px] text-fg-muted">{mainFact(t, facts)}</span>
                </span>
                <ChevronRightIcon size={18} className="shrink-0 text-fg-muted" />
              </a>
            </li>
          ))}
        </ul>
      )}
      {topics.length > STORY_TOP && (
        <button type="button" className="min-h-12 text-[16px] text-accent" aria-expanded={all} onClick={() => setAll(!all)} data-testid="story-more">
          {all ? 'Yalnız öne çıkanlar' : `${topics.length - STORY_TOP} konu daha`}
        </button>
      )}
      {out.length > 0 && (
        <p className="mt-3 text-[15px] leading-relaxed text-fg-muted" data-testid="story-others">
          Uygulamanın tanımadığı ama raporun aralık dışında gösterdiği sonuçlar: {out.map((o) => `${o.rawName} ${formatNumber(o.value, 4)} ${o.unit}`.trim()).join(', ')}. Bunları hekimine sor.
        </p>
      )}
      {data.studies.some((x) => x.findings.length > 0) && (
        <>
          <h3 className="mt-5 text-[17px] font-semibold">Görüntüleme raporların</h3>
          <ul className="mt-1 divide-y divide-ink-700">
            {data.studies
              .filter((x) => x.findings.length > 0)
              .slice(0, 4)
              .map((x) => (
                <li key={x.key}>
                  <a href={hrefFor({ name: 'story', file: x.head.id })} className="flex min-h-14 items-center gap-3 py-2" data-testid="story-study">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px]">{studyTitle(x)}</span>
                      <span className="block text-[14px] text-fg-muted">{formatDate(x.date)}</span>
                    </span>
                    <ChevronRightIcon size={18} className="shrink-0 text-fg-muted" />
                  </a>
                </li>
              ))}
          </ul>
        </>
      )}
      <p className="mt-4 text-[13px] leading-relaxed text-fg-muted">
        {data.date ? `${formatDate(data.date)} · ` : ''}Işık, konunun ilgili olduğu organı gösterir; hastalığın yerini değil. Bu anlatım teşhis değildir.
      </p>
    </>
  );
}

function Where({ topic }: { topic: StoryTopic }) {
  return (
    <>
      <p className="mb-1 text-[15px] text-accent" data-say="">
        {topic.title}
      </p>
      <Title>{topic.where}</Title>
      <Body>{topic.place}</Body>
    </>
  );
}

function Meaning({ topic, facts }: { topic: StoryTopic; facts: Facts }) {
  const [all, setAll] = useState(false);
  const list = all ? topic.findings : topic.findings.slice(0, 1);
  return (
    <>
      <Title>{topic.title}</Title>
      <div className="mt-2">
        {list.map((x) => (
          <Fact key={x.testKey} finding={x} fact={facts.get(x.testKey)} />
        ))}
        {topic.findings.length > 1 && (
          <button type="button" className="min-h-11 text-[15px] text-accent" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? 'Yalnız en belirgini' : `Bu konudaki ${topic.findings.length - 1} değer daha`}
          </button>
        )}
      </div>
      <Body>{topic.meaning}</Body>
      {topic.scene && <p className="mt-3 text-[13px] text-fg-muted">Üstteki hareketli sahne genel bir çizimdir; senin dokun değildir.</p>}
    </>
  );
}

function Fact({ finding, fact }: { finding: Finding; fact: { result: StoredResult; fileId: string } | undefined }) {
  if (!fact) return null;
  const r = fact.result;
  const tone = finding.critical ? 'text-danger' : finding.status === 'low' ? 'text-low' : 'text-high';
  return (
    <div className="border-b border-ink-700 py-3 last:border-0" data-testid="story-fact" data-test={finding.testKey}>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3" data-say={`${finding.name}: ${shown(r)}. ${plainDeviation(finding)}`}>
        <span className="text-[16px]">{finding.name}</span>
        <b className={`text-[22px] tabular-nums ${tone}`}>{shown(r)}</b>
      </p>
      <NumberLine value={r.canonicalValue ?? r.value} min={r.refMin} max={r.refMax} tone={finding.critical ? 'bg-danger' : finding.status === 'low' ? 'bg-low' : 'bg-high'} />
      <p className="mt-1 text-[14px] text-fg-muted">
        {plainDeviation(finding)}; {limitText(r)}
      </p>
      {needsVerification(r) && (
        <a href={hrefFor({ name: 'document', id: fact.fileId })} className="mt-1 inline-flex min-h-11 items-center text-[15px] text-accent">
          Bu sayı zor okundu: kâğıdındakiyle karşılaştır
        </a>
      )}
    </div>
  );
}

function Act({ topic }: { topic: StoryTopic }) {
  return (
    <AskAndUrgent ask={topic.ask} urgentSigns={topic.urgentSigns}>
      {topic.critical && (
        <div className="mt-4">
          <Banner tone="error">{CRITICAL_ADVICE}</Banner>
        </div>
      )}
    </AskAndUrgent>
  );
}

function DoctorSheet({ file, data, sex }: { file?: string | undefined; data: StoryData; sex: Sex }) {
  const sheet = useMemo(
    () => ({
      date: data.date ? formatDate(data.date) : undefined,
      lab: data.lab,
      sex: sex === 'female' ? 'Kadın' : sex === 'male' ? 'Erkek' : undefined,
      rows: [
        ...data.topics.flatMap((t) =>
          t.findings.flatMap((x) => {
            const r = data.facts.get(x.testKey)?.result;
            return r ? [{ name: x.name, value: shown(r), range: r.refText || '-', dir: x.status === 'low' ? ('low' as const) : ('high' as const), critical: x.critical, check: needsVerification(r) }] : [];
          }),
        ),
        ...data.others.flatMap((o) => (o.status === 'high' || o.status === 'low' ? [{ name: o.rawName, value: `${o.qualifier ?? ''}${formatNumber(o.value, 6)} ${o.unit}`.trim(), range: o.refText || '-', dir: o.status, critical: false, check: false }] : [])),
      ],
      questions: data.topics.slice(0, 4).flatMap((t) => t.ask.slice(0, t === data.topics[0] ? 2 : 1).map((q) => `${t.short}: ${q}`)),
    }),
    [data, sex],
  );
  return <DoctorSheetView sheet={sheet} back={{ name: 'story', ...(file ? { file } : {}) }} shareTitle="Tahlil sonuçlarım" />;
}
