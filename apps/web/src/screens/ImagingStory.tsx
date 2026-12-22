/**
 * "Bana anlat" — MR, BT, röntgen, ultrason ve benzeri yazılı raporlar. Kaynak raporun kendi cümleleridir (her
 * adımda aynen gösterilir); görüntü yorumlanmaz. 3B'de raporda adı geçen bölüm ışıklandırılır: bu, kişinin
 * görüntüsü ya da bulgunun kendisi değil, yerin genel anatomideki karşılığıdır.
 */
import { useMemo, useState } from 'react';
import { type ResultStatus, formatNumber, structureById } from '@kh/catalog';
import { STORY_TOP } from '@kh/analysis';
import type { StructureHighlight } from '../anatomy/highlight';
import { DoctorSheetView } from '../components/DoctorSheetView';
import type { StoryView } from '../components/StoryStage';
import { AskAndUrgent, Body, NumberLine, StoryShell, Title } from '../components/StoryShell';
import { AlertIcon, ChevronRightIcon } from '../components/icons';
import { bodyFor } from '../lib/bodyChoice';
import { formatDate } from '../lib/format';
import { studyTitle } from '../lib/imaging';
import type { ImagingFinding } from '../lib/imagingFindings';
import { type ImagingTopic, type StoryLevel, imagingSummary, imagingTopics, sizeLike } from '../lib/imagingStory';
import type { ImagingStudy } from '../lib/imagingStudies';
import { useSex } from '../lib/interpretation';
import { type Route, go, hrefFor } from '../state/router';
import { useSetting } from '../state/settings';

const DOT: Record<StoryLevel, string> = { urgent: 'bg-danger', soon: 'bg-high', talk: 'bg-accent' };
const LIT: StructureHighlight = { status: 'mixed', score: 2, tests: [] };
const URGENT_TEXT = 'Raporunda bekletilmemesi gereken bir ifade var. Hekimin bunu sana zaten söylemediyse bugün bir sağlık kuruluşuna başvur; kendini kötü hissediyorsan 112’yi ara.';

export function ImagingStory({ study, topic: topicId, step: rawStep }: { study: ImagingStudy; topic?: string | undefined; step: number }) {
  const sex = useSex();
  const [bodyPref] = useSetting('bodyModel');
  const topics = useMemo(() => imagingTopics(study), [study]);
  const file = study.head.id;
  const topic = topics.find((t) => t.id === topicId);
  const step = topic ? rawStep : 0;
  const index = topic ? topics.indexOf(topic) : -1;
  const next = topics[index + 1];
  const route = (t?: string, n?: number): Route => ({ name: 'story', file, ...(t ? { topic: t, step: n ?? 1 } : {}) });

  const view = useMemo<StoryView>(() => {
    // Yalnız iskeleti ilgilendiren raporda bütün vücut bir şey anlatmaz: doğrudan o yere bakılır
    const only = topics.length && topics.every((t) => t.view.structure === 'bones') ? topics[0] : undefined;
    const v = (topic ?? only)?.view;
    return v?.structure ? { kind: 'organ', ...v, structure: v.structure } : { kind: 'all' };
  }, [topic, topics]);
  const highlights = useMemo(() => new Map((topic ? [topic] : topics.slice(0, STORY_TOP)).flatMap((t) => (t.view.structure && t.view.structure !== 'bones' ? [[t.view.structure, LIT] as const] : []))), [topic, topics]);
  const body = bodyFor((topic ? [topic] : topics).map((t) => t.view.structure).find((s) => s && structureById.get(s)?.sex), bodyPref, sex);

  if (!study.findings.length)
    return (
      <div className="mx-auto flex h-full max-w-md flex-col justify-center gap-4 p-6" data-testid="story-empty">
        <p className="text-lg leading-relaxed">
          Bu belgede okuyabildiğim bir rapor yazısı yok. Film ya da kesitin kendisine bakıp sana anlatmam; bunu radyolog yapar.
        </p>
        <p className="text-[16px] leading-relaxed text-fg-muted">Hastanenin verdiği yazılı raporu (PDF ya da fotoğraf) yüklersen onu adım adım anlatırım.</p>
        <button type="button" className="btn-primary min-h-12" onClick={() => go({ name: 'add' })}>
          Raporu yükle
        </button>
        <button type="button" className="btn-ghost min-h-12" onClick={() => go({ name: 'document', id: file })}>
          Belgeye dön
        </button>
      </div>
    );
  if (topicId === 'doktor') return <Sheet study={study} topics={topics} sex={sex} back={route()} />;

  return (
    <StoryShell
      page={topic ? { id: topic.id, label: `${topic.short} · ${index + 1}/${topics.length}` } : { id: '', label: studyTitle(study) }}
      step={step}
      forward={topic ? (step < 3 ? route(topic.id, step + 1) : next ? route(next.id, 1) : route('doktor')) : topics[0] ? route(topics[0].id, 1) : null}
      backward={topic ? (step > 1 ? route(topic.id, step - 1) : index > 0 ? route(topics[index - 1]!.id, 3) : route()) : null}
      close={topic ? route() : { name: 'document', id: file }}
      nextLabel={!topic ? 'Bana anlat' : step < 3 ? 'Devam' : next ? `Sonraki konu: ${next.short}` : 'Doktor için sayfa'}
      extra={
        !topic
          ? { label: 'Raporu aç', route: { name: 'document', id: file } }
          : step === 1 && topic.view.structure
            ? { label: 'Organı keşfet', route: { name: 'body', structure: topic.view.structure } }
            : step === 3 && next
              ? { label: 'Doktor için sayfa', route: route('doktor') }
              : undefined
      }
      stage={{ view, body, highlights, label: topic ? `3B görüntü: ${topic.structureName}` : '3B insan vücudu; raporda geçen yerler ışıklı' }}
    >
      {!topic ? <Summary study={study} topics={topics} /> : step === 1 ? <Where topic={topic} /> : step === 2 ? <Meaning topic={topic} study={study} /> : <AskAndUrgent ask={topic.ask} urgentSigns={topic.urgentSigns} />}
    </StoryShell>
  );
}

const isScan = (s: ImagingStudy) => s.note?.method === 'ocr' || s.note?.method === 'mixed';

function Summary({ study, topics }: { study: ImagingStudy; topics: ImagingTopic[] }) {
  const s = useMemo(() => imagingSummary(study.findings, topics), [study, topics]);
  const [all, setAll] = useState(false);
  const list = all ? topics : topics.slice(0, STORY_TOP);
  const urgent = topics.filter((t) => t.level === 'urgent');
  return (
    <>
      {urgent.length > 0 && (
        <div className="mb-4 flex gap-3 rounded-2xl border border-danger/50 bg-danger/10 p-4" role="alert" data-testid="story-critical">
          <AlertIcon size={22} className="mt-0.5 shrink-0 text-danger" />
          <p className="text-[16px] leading-relaxed" data-say="">
            {URGENT_TEXT}
          </p>
        </div>
      )}
      <Title>{s.headline}</Title>
      <Body>
        {s.detail}
        {!topics.length && ' Bu, her şeyin yolunda olduğunu göstermez; şikâyetin sürüyorsa hekimine söyle.'}
      </Body>
      {list.length > 0 && (
        <ul className="mt-3 divide-y divide-ink-700">
          {list.map((t) => (
            <li key={t.id}>
              <a href={hrefFor({ name: 'story', file: study.head.id, topic: t.id, step: 1 })} className="flex min-h-[64px] items-center gap-4 py-3" data-testid="story-topic" data-topic={t.id}>
                <i className={`h-3.5 w-3.5 shrink-0 rounded-full ${DOT[t.level]}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] font-semibold leading-snug" data-say="">
                    {t.title}
                  </span>
                  <Level t={t} />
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
      {s.biopsy && (
        <p className="mt-3 rounded-2xl border border-ink-600 px-4 py-3 text-[16px] leading-relaxed" data-say="" data-testid="story-biopsy">
          Raporda parça (biyopsi) alındığı yazıyor. Onun sonucu ayrı bir patoloji raporuyla çıkar; ne zaman hazır olacağını sor.
        </p>
      )}
      <Sentences title="Anlayamadığım cümleler" note="Bunlara “normal” demiyorum. Doktoruna aynen okuyabilirsin." items={s.unclear} id="unclear" />
      <Sentences title="Değerlendirilemeyen yerler" note="Radyolog bu bölümleri net görememiş: normal ya da anormal denemez." items={s.notAssessed} id="not-assessed" />
      <Sentences title="Olağan ya da “görülmedi” yazanlar" items={s.normal} id="normal" />
      <Sentences title="Yalnızca ölçü yazanlar" items={s.measured} id="measured" />
      <p className="mt-4 text-[13px] leading-relaxed text-fg-muted">
        {study.dateKnown ? `${formatDate(study.date)} · ` : ''}
        {isScan(study) ? 'Yazı fotoğraftan okundu, harf hatası olabilir. ' : ''}Yalnızca raporun yazısı anlatılır; filmin kendisine bakılmaz. Bu anlatım teşhis değildir.
      </p>
    </>
  );
}

const LEVEL_TEXT: Record<StoryLevel, string> = { urgent: 'Bugün bir hekime ulaş', soon: 'Randevunu geciktirme', talk: 'Sıradaki görüşmede konuş' };
const Level = ({ t }: { t: ImagingTopic }) => (
  <span className={`mt-0.5 block text-[15px] ${t.level === 'urgent' ? 'text-danger' : t.level === 'soon' ? 'text-high' : 'text-fg-muted'}`}>
    {LEVEL_TEXT[t.level]}
    {t.uncertain ? ' · rapor kesin söylemiyor' : ''}
  </span>
);

function Sentences({ title, note, items, id }: { title: string; note?: string; items: ImagingFinding[]; id: string }) {
  if (!items.length) return null;
  return (
    <details className="mt-3 rounded-2xl border border-ink-700 px-4" data-testid={`story-${id}`}>
      <summary className="flex min-h-12 cursor-pointer items-center text-[16px]">
        {title} ({items.length})
      </summary>
      {note && <p className="pb-2 text-[15px] text-fg-muted">{note}</p>}
      <ul className="space-y-2 pb-3 text-[15px] leading-relaxed text-fg-muted">
        {items.map((f, i) => (
          <li key={i}>“{f.text}”</li>
        ))}
      </ul>
    </details>
  );
}

function Where({ topic }: { topic: ImagingTopic }) {
  return (
    <>
      <p className="mb-1 text-[15px] text-accent" data-say="">
        {topic.title}
      </p>
      <Title>{topic.where}</Title>
      {topic.place && <Body>{topic.place}</Body>}
      <p className="mt-3 text-[13px] leading-relaxed text-fg-muted">
        {topic.view.structure ? 'Işık, raporda adı geçen yeri genel bir modelde gösterir. Senin filmin ya da bulgunun kendisi değildir.' : 'Rapor yerini söylemediği için modelde bir yer seçmedim.'}
      </p>
    </>
  );
}

function Meaning({ topic, study }: { topic: ImagingTopic; study: ImagingStudy }) {
  const [all, setAll] = useState(false);
  // En ayrıntılı cümle önce; "Sonuç"taki yinelenenler istenince
  const quotes = useMemo(() => [...new Set([...topic.findings].sort((a, b) => b.text.length - a.text.length).map((f) => f.text))], [topic]);
  const change = topic.findings.find((f) => f.temporal)?.temporal;
  return (
    <>
      <Title>{topic.title}</Title>
      {topic.uncertain && <Body>Rapor bunu kesin söylemiyor, bir olasılık olarak yazıyor.</Body>}
      {(all ? quotes : quotes.slice(0, 1)).map((q) => (
        <blockquote key={q} className="mt-3 rounded-2xl border border-ink-600 px-4 py-3" data-testid="story-quote">
          <p className="text-[13px] text-fg-muted">Raporunda yazan</p>
          <p className="mt-0.5 text-[16px] leading-relaxed" lang="tr">
            “{q}”
          </p>
        </blockquote>
      ))}
      {quotes.length > 1 && (
        <button type="button" className="min-h-11 text-[15px] text-accent" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Yalnız ilk cümle' : `Bu konudaki ${quotes.length - 1} cümle daha`}
        </button>
      )}
      {isScan(study) && (
        <a href={hrefFor({ name: 'document', id: study.head.id })} className="flex min-h-11 items-center text-[15px] text-accent">
          Yazı fotoğraftan okundu: kâğıdındakiyle karşılaştır
        </a>
      )}
      <Body>{topic.meaning}</Body>
      {topic.sizeMm !== undefined && <Size mm={topic.sizeMm} />}
      {change && change !== 'stable' && change !== 'resolved' && (
        <Body>{change === 'new' ? 'Önceki çekimde yokmuş, yeni çıkmış.' : change === 'increased' ? 'Önceki çekime göre arttığı yazıyor; bunu hekimine mutlaka söyle.' : 'Önceki çekime göre azaldığı yazıyor.'}</Body>
      )}
      {(change === 'stable' || change === 'resolved') && <Body>{change === 'stable' ? 'Önceki çekime göre değişmemiş; bu genellikle iyi bir işarettir.' : 'Önceki çekimdeki bulgunun kaybolduğu yazıyor.'}</Body>}
      {topic.measures.map((m) => (
        <div key={`${m.def.key}-${m.site ?? ''}-${m.value}`} className="mt-3 border-t border-ink-700 pt-3" data-testid="story-fact">
          <p className="flex flex-wrap items-baseline justify-between gap-x-3" data-say={`${m.def.short}: ${formatNumber(m.value, 4)} ${m.def.unit}`}>
            <span className="text-[16px]">
              {m.def.short}
              {m.site ? ` · ${m.site}` : ''}
            </span>
            <b className={`text-[22px] tabular-nums ${tone(m.status)}`}>
              {formatNumber(m.value, 4)} {m.def.unit}
            </b>
          </p>
          <NumberLine value={m.value} min={m.range.min} max={m.range.max} tone={m.status === 'low' ? 'bg-low' : 'bg-high'} />
          <p className="mt-1 text-[14px] text-fg-muted">
            Genel aralık {m.range.min !== undefined && m.range.max !== undefined ? `${formatNumber(m.range.min, 4)} - ${formatNumber(m.range.max, 4)}` : m.range.max !== undefined ? `en çok ${formatNumber(m.range.max, 4)}` : `en az ${formatNumber(m.range.min!, 4)}`} {m.def.unit}; boya ve
            yaşa göre değişir.
          </p>
        </div>
      ))}
      {topic.also.map((x) => (
        <Body key={x}>{x}</Body>
      ))}
    </>
  );
}
const tone = (s: ResultStatus) => (s === 'low' ? 'text-low' : 'text-high');

const COIN = 26.15;
/** Ölçünün 1 TL'nin yanındaki görüntüsü: ikisi aynı ölçekte çizilir. */
function Size({ mm }: { mm: number }) {
  const like = sizeLike(mm);
  if (!like) return null;
  const top = Math.max(mm, COIN);
  const k = 74 / top;
  const d = Math.max(3, mm * k);
  return (
    <div className="mt-4 flex items-center gap-4 rounded-2xl border border-ink-600 px-4 py-3" data-testid="story-size">
      <svg width={COIN * k + d + 14} height={78} aria-hidden="true" className="shrink-0">
        <circle cx={(COIN * k) / 2 + 1} cy={39} r={(COIN * k) / 2} fill="none" stroke="currentColor" strokeWidth="1.5" className="text-fg-muted" />
        <text x={(COIN * k) / 2 + 1} y={39} textAnchor="middle" dominantBaseline="central" className="fill-fg-muted" fontSize={Math.max(9, COIN * k * 0.24)}>
          1 TL
        </text>
        <circle cx={COIN * k + 10 + d / 2} cy={39} r={d / 2} className="fill-high" />
      </svg>
      <p className="text-[16px] leading-snug" data-say="">
        Raporda yazan ölçü {formatNumber(mm, 3)} mm: yaklaşık bir {like} kadar.
      </p>
    </div>
  );
}

function Sheet({ study, topics, sex, back }: { study: ImagingStudy; topics: ImagingTopic[]; sex: ReturnType<typeof useSex>; back: Route }) {
  const sheet = useMemo(() => {
    const s = imagingSummary(study.findings, topics);
    const longest = (t: ImagingTopic) => [...t.findings].sort((a, b) => b.text.length - a.text.length)[0]?.text;
    return {
      title: 'Raporumda sormak istediklerim',
      date: study.dateKnown ? formatDate(study.date) : undefined,
      lab: studyTitle(study),
      sex: sex === 'female' ? 'Kadın' : sex === 'male' ? 'Erkek' : undefined,
      rows: [],
      quotes: [
        ...topics.map((t) => ({
          where: t.short,
          text: longest(t) ?? t.measures.map((m) => `${m.def.nameTr}${m.site ? ` (${m.site})` : ''}: ${formatNumber(m.value, 4)} ${m.def.unit}`).join(', '),
          ...(t.level === 'urgent' ? { note: 'bekletilmemesi gereken ifade' } : isScan(study) ? { note: 'fotoğraftan okundu, kâğıttan bak' } : {}),
        })),
        ...s.unclear.map((f) => ({ where: 'Anlamını soracağım', text: f.text })),
      ],
      questions: topics.slice(0, 4).flatMap((t) => t.ask.slice(0, t === topics[0] ? 2 : 1).map((q) => `${t.short}: ${q}`)),
      foot: 'Kan Haritası ile kişinin kendi raporundaki cümlelerden hazırlandı. Teşhis değildir; asıl belge raporun kendisidir.',
    };
  }, [study, topics, sex]);
  return <DoctorSheetView sheet={sheet} back={back} shareTitle="Raporum" />;
}
