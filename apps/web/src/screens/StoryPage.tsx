/**
 * "Bana anlat": onaylanmış tahlilin tıp bilmeyen birine, sırayla ve sade dille anlatımı.
 *   özet → her konu için 1 Neresi? · 2 Ne demek? · 3 Ne yapmalıyım? → hekim için tek sayfa
 * Metinler `@kh/analysis` story modülünden (kurallı, hazır cümleler), sayılar yalnızca kayıtlı sonuçtan gelir.
 */
import { type ReactNode, type TouchEvent, Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { CRITICAL_ADVICE, type Finding, type ResultStatus, type Sex, formatNumber, structureById } from '@kh/catalog';
import { STORY_TOP, type StoryTopic, plainDeviation, storySummary, storyTopics } from '@kh/analysis';
import { AlertIcon, ChevronLeftIcon, ChevronRightIcon, PauseIcon, PlayIcon, SpinnerIcon, XIcon } from '../components/icons';
import type { StoryView } from '../components/StoryStage';
import { Banner } from '../components/ui';
import type { StructureHighlight } from '../anatomy/highlight';
import { bodyFor } from '../lib/bodyChoice';
import { doctorSheetText, drawDoctorSheet } from '../lib/doctorSheet';
import { formatDate } from '../lib/format';
import { interpretSeries, useSex } from '../lib/interpretation';
import { type StoredOther, type StoredResult, needsVerification, unitLabel } from '../lib/reports';
import { shareOrCopy } from '../lib/share';
import { useSpeech } from '../lib/speech';
import { type TestSeries, buildOthers, buildSeries, reportDate, useReports } from '../lib/useReports';
import { platform } from '../platform';
import { type Route, go, hrefFor } from '../state/router';
import { useSetting } from '../state/settings';

const StoryStage = lazy(() => import('../components/StoryStage'));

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
  if (!data)
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-fg-muted">
        <SpinnerIcon size={16} /> Sonuçların hazırlanıyor…
      </div>
    );
  if (!data.series.length && !data.others.length) return <Notice text="Anlatılacak onaylı bir sonuç yok. Önce tahlilini yükle ve okunan değerleri onayla." />;
  const topic = data.topics.find((t) => t.id === topicId);
  if (topicId === 'doktor') return <DoctorSheet file={file} data={data} sex={sex} />;
  return <Story file={file} data={data} topic={topic} step={topic ? step : 0} sex={sex} />;
}

export interface StoryData {
  series: TestSeries[];
  interp: ReturnType<typeof interpretSeries>;
  topics: StoryTopic[];
  others: StoredOther[];
  facts: Facts;
  date: string | undefined;
  lab: string | undefined;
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

  const text = useRef<HTMLDivElement>(null);
  const speech = useSpeech(`${topic?.id ?? 'ozet'}/${step}`);
  useEffect(() => {
    text.current?.scrollTo(0, 0);
    text.current?.focus({ preventScroll: true });
  }, [topic?.id, step]);

  // Yazı alanında sağa/sola kaydırma: önceki/sonraki adım (3B alanda sürükleme modeli döndürür)
  const start = useRef<{ x: number; y: number } | null>(null);
  const touchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    start.current = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY } : null;
  };
  const touchEnd = (e: TouchEvent) => {
    const a = start.current;
    const b = e.changedTouches[0];
    start.current = null;
    if (!a || !b) return;
    const dx = b.clientX - a.x;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(b.clientY - a.y) * 1.8) return;
    const to = dx < 0 ? forward : backward;
    if (to) go(to);
  };

  const spoken = () => (text.current ? [...text.current.querySelectorAll<HTMLElement>('[data-say]')].map((e) => e.dataset.say || e.innerText).join('. ').replace(/\s+/g, ' ').replace(/([.!?:])\./g, '$1') : '');
  const stageHidden = step === 3;

  return (
    <div className="flex h-full min-h-0 flex-col bg-ink-950" data-testid="story" data-topic={topic?.id ?? ''} data-step={step}>
      <header className="flex shrink-0 items-center gap-3 px-3 pt-2">
        {backward ? (
          <a href={hrefFor(backward)} className="icon-btn h-11 w-11" aria-label="Geri">
            <ChevronLeftIcon size={20} />
          </a>
        ) : (
          <span className="w-2" />
        )}
        {topic ? (
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="flex gap-1.5" role="img" aria-label={`Adım ${step} / 3`}>
              {[1, 2, 3].map((n) => (
                <i key={n} className={`h-1 w-5 rounded-full min-[380px]:w-7 ${n <= step ? 'bg-accent' : 'bg-ink-600'}`} />
              ))}
            </span>
            <span className="truncate text-sm text-fg-muted">
              {topic.short} · {index + 1}/{topics.length}
            </span>
          </div>
        ) : (
          <h1 className="min-w-0 flex-1 truncate text-[16px] font-semibold">{file ? 'Raporunun özeti' : 'Sonuçlarının özeti'}</h1>
        )}
        <button type="button" className="icon-btn h-11 w-11" aria-label="Kapat" onClick={() => go(topic ? route() : file ? { name: 'document', id: file } : { name: 'results' })}>
          <XIcon size={18} />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col side:flex-row">
        <div className={`min-h-0 shrink-0 side:h-auto side:flex-1 ${stageHidden ? 'hidden side:block' : topic ? 'h-[42%]' : 'h-[38%]'}`}>
          <Suspense fallback={null}>
            <StoryStage view={view} body={body} highlights={highlights} label={topic ? `3B görüntü: ${topic.structureName}` : '3B insan vücudu; konularla ilgili organlar ışıklı'} />
          </Suspense>
        </div>
        <section className="flex min-h-0 flex-1 flex-col side:max-w-[min(30rem,48vw)] side:border-l side:border-ink-700">
          <div ref={text} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-3 outline-none lg:px-8 lg:pt-6" onTouchStart={touchStart} onTouchEnd={touchEnd} data-testid="story-text">
            {!topic ? <Summary data={data} file={file} /> : step === 1 ? <Where topic={topic} /> : step === 2 ? <Meaning topic={topic} facts={data.facts} /> : <Act topic={topic} />}
          </div>
          <footer className="safe-bottom shrink-0">
            <div className="px-5 pb-3 pt-2 lg:px-8">
            {forward && (
              <a href={hrefFor(forward)} className="btn-primary min-h-14 w-full rounded-full text-[17px]" data-testid="story-next">
                {!topic ? 'Bana anlat' : step < 3 ? 'Devam' : next ? `Sonraki konu: ${next.short}` : 'Doktor için sayfa'}
                <ChevronRightIcon size={18} />
              </a>
            )}
            <div className="mt-2 flex gap-2">
              {speech.shown && (
                <button type="button" className="btn-ghost min-h-12 flex-1 rounded-full" aria-pressed={speech.speaking} onClick={() => (speech.speaking ? speech.stop() : void speech.speak(spoken()))} data-testid="story-listen">
                  {speech.speaking ? <PauseIcon size={16} /> : <PlayIcon size={16} />} {speech.speaking ? 'Durdur' : 'Sesli dinle'}
                </button>
              )}
              {!topic ? (
                <a href={hrefFor(file ? { name: 'document', id: file } : { name: 'results' })} className="btn-ghost min-h-12 flex-1 rounded-full">
                  Tüm değerler
                </a>
              ) : step === 1 ? (
                <a href={hrefFor({ name: 'body', structure: topic.structure })} className="btn-ghost min-h-12 flex-1 rounded-full">
                  Organı keşfet
                </a>
              ) : step === 3 && next ? (
                <a href={hrefFor(route('doktor'))} className="btn-ghost min-h-12 flex-1 rounded-full">
                  Doktor için sayfa
                </a>
              ) : null}
            </div>
            {speech.note && (
              <p className="mt-2 text-[13px] leading-relaxed text-fg-muted" role="status">
                {speech.note}
              </p>
            )}
            </div>
          </footer>
        </section>
      </div>
    </div>
  );
}

const Title = ({ children }: { children: ReactNode }) => (
  <h2 className="text-[27px] font-semibold leading-[1.18] tracking-tight [text-wrap:balance]" data-say="" data-testid="story-title">
    {children}
  </h2>
);
const Body = ({ children }: { children: ReactNode }) => (
  <p className="mt-3 text-[17px] leading-relaxed text-fg-muted" data-say="">
    {children}
  </p>
);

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

/** Değerin aralığa göre yeri. Ekran okuyucu aynı bilgiyi yanındaki yazıdan alır. */
export function NumberLine({ value, min, max, tone }: { value: number; min?: number | undefined; max?: number | undefined; tone: string }) {
  if ((min === undefined && max === undefined) || !Number.isFinite(value)) return null;
  const lo = min ?? Math.min(0, max!);
  const hi = max ?? Math.max(min! * 1.6, value);
  const span = Math.max(hi - lo, Math.abs(hi) * 0.1, 1e-6);
  const right = Math.max(max === undefined ? hi : hi + span * 0.35, value + Math.abs(value - lo) * 0.12);
  const floor = min === undefined ? lo : lo - span * 0.35;
  const raw = Math.min(floor, value - span * 0.12);
  const left = lo >= 0 && value >= 0 ? Math.max(0, raw) : raw;
  const at = (v: number) => `${(Math.min(1, Math.max(0, (v - left) / (right - left))) * 100).toFixed(2)}%`;
  return (
    <div className="mt-3" aria-hidden="true">
      <div className="relative h-3 rounded-full bg-ink-600">
        <span className="absolute inset-y-0 rounded-full bg-accent/60" style={{ left: min === undefined ? '0%' : at(lo), right: max === undefined ? '0%' : `calc(100% - ${at(hi)})` }} />
        <span className={`absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-ink-950 ${tone}`} style={{ left: `clamp(10px, ${at(value)}, calc(100% - 10px))` }} />
      </div>
    </div>
  );
}

function Act({ topic }: { topic: StoryTopic }) {
  return (
    <>
      <Title>Doktoruna bunları sorabilirsin</Title>
      <ul className="mt-4 space-y-2.5">
        {topic.ask.map((q) => (
          <li key={q} className="rounded-2xl border border-ink-600 px-4 py-3.5 text-[17px] leading-snug" data-say="">
            {q}
          </li>
        ))}
      </ul>
      <h3 className="mt-6 text-[19px] font-semibold" data-say="">
        Beklemeden başvur
      </h3>
      <p className="mt-1.5 text-[17px] leading-relaxed text-fg-muted" data-say="">
        {topic.urgentSigns} hemen bir sağlık kuruluşuna git ya da 112’yi ara.
      </p>
      {topic.critical && (
        <div className="mt-4">
          <Banner tone="error">{CRITICAL_ADVICE}</Banner>
        </div>
      )}
      <p className="mt-5 text-[13px] leading-relaxed text-fg-muted">İlaçlarını kendi başına bırakma ya da değiştirme. Bu anlatım geneldir; kararı hekimin verir.</p>
    </>
  );
}

function DoctorSheet({ file, data, sex }: { file?: string | undefined; data: StoryData; sex: Sex }) {
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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
  const save = async () => {
    setBusy(true);
    setNote(null);
    try {
      const bytes = await drawDoctorSheet(sheet);
      setNote((await platform.files.save('doktor-sayfasi.png', bytes, 'image/png')) ? 'Sayfa kaydedildi. Doktoruna telefonundan gösterebilir ya da yazdırabilirsin.' : 'Kaydetme iptal edildi.');
    } catch {
      setNote('Sayfa kaydedilemedi. Metin olarak paylaşmayı deneyebilirsin.');
    }
    setBusy(false);
  };
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="doctor-sheet">
      <header className="flex shrink-0 items-center gap-2 px-3 pt-2">
        <button type="button" className="icon-btn h-11 w-11" aria-label="Geri" onClick={() => go({ name: 'story', ...(file ? { file } : {}) })}>
          <ChevronLeftIcon size={20} />
        </button>
        <h1 className="text-[16px] font-semibold">Doktor için tek sayfa</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <article className="mx-auto max-w-2xl rounded-2xl bg-[#fbfaf7] p-5 text-[15px] leading-relaxed text-[#1d2430] md:p-8">
          <h2 className="text-[20px] font-semibold">Aralık dışındaki sonuçlarım</h2>
          <p className="text-[#566072]">{[sheet.date, sheet.lab, sheet.sex].filter(Boolean).join(' · ')}</p>
          {sheet.rows.length ? (
            <table className="mt-3 w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#c9ccd3] text-[13px] text-[#566072]">
                  <th className="py-1.5 pr-2 font-medium">Test</th>
                  <th className="py-1.5 pr-2 font-medium">Sonuç</th>
                  <th className="py-1.5 font-medium">Aralık</th>
                </tr>
              </thead>
              <tbody>
                {sheet.rows.map((r, i) => (
                  <tr key={`${r.name}-${i}`} className="border-b border-[#e6e5e0] align-top">
                    <td className="py-2 pr-2">
                      {r.name}
                      {r.check && <span className="block text-[12px] text-[#8a4b00]">okuma şüpheli, kâğıttan bak</span>}
                    </td>
                    <td className="py-2 pr-2 font-semibold tabular-nums">
                      {r.dir === 'high' ? '▲' : '▼'} {r.value}
                      {r.critical && <span className="block text-[12px] text-[#a3201b]">acil düzey</span>}
                    </td>
                    <td className="py-2 tabular-nums">{r.range}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-3">Aralık dışında sonuç yok.</p>
          )}
          {sheet.questions.length > 0 && (
            <>
              <h2 className="mt-5 text-[18px] font-semibold">Sormak istediklerim</h2>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {sheet.questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-5 text-[12.5px] text-[#566072]">Kan Haritası ile kişinin kendi raporundan hazırlandı. Teşhis değildir; asıl belge laboratuvar raporudur.</p>
        </article>
      </div>
      <footer className="safe-bottom shrink-0">
        <div className="mx-auto w-full max-w-2xl px-4 pb-3 pt-2">
        <button type="button" className="btn-primary min-h-14 w-full rounded-full text-[17px]" disabled={busy} onClick={() => void save()}>
          {busy && <SpinnerIcon size={16} />} Resim olarak kaydet
        </button>
        <button type="button" className="btn-ghost mt-2 min-h-12 w-full rounded-full" onClick={() => void shareOrCopy('Tahlil sonuçlarım', doctorSheetText(sheet)).then(setNote)}>
          Metin olarak paylaş
        </button>
        {note && (
          <p className="mt-2 text-sm text-fg-muted" role="status">
            {note}
          </p>
        )}
        </div>
      </footer>
    </div>
  );
}
