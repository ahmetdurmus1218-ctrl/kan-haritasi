import { useMemo, useState } from 'react';
import { structureById } from '@kh/catalog';
import { go } from '../state/router';
import { interiorForStructure } from '../lib/anatomyNav';
import { ORGANS, insidesOf } from '../anatomy/organs';
import { INSIDE } from '../explore/inside/registry';
import { type FindingStatus, type ImagingFinding, normalInfo } from '../lib/imagingFindings';
import { useImagingStudies } from '../lib/imagingStudies';
import { sentencesOf } from '../lib/reportSteps';
import { BodyIcon } from './icons';

export const FINDING_TONE: Record<FindingStatus, { label: string; cls: string }> = {
  abnormal: { label: 'Dikkat', cls: 'border-high/40 bg-high/10 text-high' },
  uncertain: {
    label: 'Belirsiz',
    cls: 'border-caution/40 bg-caution/10 text-caution-fg',
  },
  normal: { label: 'Olağan', cls: 'border-accent/30 bg-accent/5 text-accent' },
  'not-assessed': { label: 'Değerlendirilemedi', cls: 'border-dashed border-ink-500 text-fg-muted' },
};

/** Rapor cümlesinin etiketi: "izlenmedi" (bulgu yok) olağan ifadeden de ayrı gösterilir. */
export function findingTone(f: Pick<ImagingFinding, 'status' | 'negated' | 'unclear'>): { label: string; cls: string } {
  if (f.negated) return { label: 'Bulunmadı · raporda izlenmedi', cls: 'border-ink-500 text-fg-muted' };
  if (f.unclear) return { label: 'Anlaşılamadı · doktoruna sor', cls: 'border-ink-500 text-fg-muted' };
  return FINDING_TONE[f.status];
}

const SECTION_LABEL: Partial<Record<ImagingFinding['section'], string>> = { bulgular: 'Bulgular bölümü', sonuc: 'Sonuç bölümü', diger: 'rapor gövdesi' };

const SEVERITY_TR = { mild: 'hafif', moderate: 'orta', severe: 'belirgin / ileri' } as const;
const TEMPORAL_TR = { new: 'yeni', stable: 'stabil', increased: 'artmış', decreased: 'azalmış', resolved: 'kaybolmuş' } as const;

const ORDER: Record<FindingStatus, number> = {
  abnormal: 0,
  uncertain: 1,
  'not-assessed': 2,
  normal: 3,
};

/** Bulgunun gideceği 3B yer: yapı ve (modelde varsa) bölüm. */
export function openFinding(f: ImagingFinding) {
  if (!f.structure) return;
  go(f.part ? { name: 'body', structure: f.structure, part: f.part } : { name: 'body', structure: f.structure });
}

function FindingItem({ f, onSteps }: { f: ImagingFinding; onSteps?: () => void }) {
  const [open, setOpen] = useState(false);
  const tone = findingTone(f);
  const s = f.structure ? structureById.get(f.structure) : undefined;
  const normal = f.structure ? (normalInfo(f.structure, f.part) ?? ORGANS[f.structure]?.function) : undefined;
  const inside = f.structure ? insidesOf(f.structure)[0] : undefined;
  const meaning = f.terms.filter((t) => t.key !== 'klinik-korelasyon');
  return (
    <li className="rounded-xl border border-ink-600/60 bg-ink-850/60 p-3">
      <div className="flex items-start gap-2.5">
        <span className={`mt-0.5 shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${tone.cls}`}>{tone.label}</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-fg">{f.label}</p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-fg-muted">“{f.text}”</p>
          {(f.severity || f.temporal || f.recommendation) && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {f.severity && <span className="rounded-md border border-ink-600 px-1.5 py-0.5 text-[10.5px] text-fg-muted">Raporda derece: {SEVERITY_TR[f.severity]}</span>}
              {f.temporal && <span className="rounded-md border border-ink-600 px-1.5 py-0.5 text-[10.5px] text-fg-muted">Önceki tetkike göre: {TEMPORAL_TR[f.temporal]}</span>}
              {f.recommendation && <span className="rounded-md border border-low/40 px-1.5 py-0.5 text-[10.5px] text-low">Raporda öneri var</span>}
            </div>
          )}
          <p className="mt-1 text-[11px] leading-relaxed text-fg-faint">
            <span className="font-medium text-fg-muted">Kaynak: RAPOR</span> (rapordan okunan; görüntü analizi değil) · {SECTION_LABEL[f.section] ?? 'rapor'}
            {f.size ? ` · Ölçü: ${f.size}` : ''}
            {f.structure ? (f.located === 'text' ? ' · Yaklaşık anatomik konum — rapor/metin tabanlı (görüntü üzerinde piksel konumu değil)' : ` · Konum yaklaşık: cümlede yer adı yok, belgenin bölgesi (${s?.nameTr ?? ''}) kullanıldı`) : ' · Konum belirlenemedi'}
          </p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5 pl-[3.25rem]">
        {onSteps && (
          <button type="button" className="btn-primary px-2.5 py-1 text-xs" onClick={onSteps} data-testid="sentence-steps">
            Adım adım gör
          </button>
        )}
        {s && (
          <button type="button" className="btn-ghost px-2.5 py-1 text-xs" onClick={() => openFinding(f)}>
            <BodyIcon size={13} /> {f.located === 'text' ? 'Vücutta göster' : 'Vücutta göster (yaklaşık)'}
          </button>
        )}
        {f.structure && interiorForStructure(f.structure) && (
          <button type="button" className="btn-ghost px-2.5 py-1 text-xs" onClick={() => go({ name: 'interior', id: interiorForStructure(f.structure!)!.organId })}>
            İçine gir · {interiorForStructure(f.structure)!.name}
          </button>
        )}
        {inside && f.structure && (
          <button
            type="button"
            className="btn-ghost px-2.5 py-1 text-xs"
            onClick={() =>
              go({
                name: 'simulation',
                id: inside,
                from: f.structure,
                mode: 'temel',
              })
            }
          >
            ↘ Daha derine in · {INSIDE[inside].title}
          </button>
        )}
        {(normal || meaning.length > 0) && (
          <button type="button" className="btn-ghost px-2.5 py-1 text-xs" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? 'Karşılaştırmayı kapat' : 'Normal ile karşılaştır'}
          </button>
        )}
      </div>
      {open && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div className="rounded-lg border border-accent/25 bg-accent/5 p-2.5">
            <p className="label-caps text-accent">Normalde</p>
            <p className="mt-1 text-[13px] leading-relaxed text-fg-muted">{normal ?? 'Bu yapı için kısa açıklama yok.'}</p>
          </div>
          <div className={`rounded-lg border p-2.5 ${f.status === 'normal' ? 'border-accent/25 bg-accent/5' : 'border-caution/30 bg-caution/5'}`}>
            <p className="label-caps">Raporunda</p>
            <p className="mt-1 text-[13px] leading-relaxed text-fg-muted">{f.text}</p>
          </div>
          {meaning.map((t) => (
            <div key={t.key} className="rounded-lg border border-ink-600/60 p-2.5 sm:col-span-2">
              <p className="label-caps">{t.term} · genel anlamı</p>
              <p className="mt-1 text-[13px] leading-relaxed text-fg-muted">{t.meaning}</p>
            </div>
          ))}
          <p className="text-[11px] leading-relaxed text-fg-faint sm:col-span-2">
            3B model ve iç sahneler normal anatomiyi gösterir; raporundaki bulgunun görüntüsü değildir. Bulgunun sana özel anlamını raporu yazan ve seni takip eden hekim
            değerlendirir.
          </p>
        </div>
      )}
    </li>
  );
}

/** Rapordan çıkarılan bulgular: dikkat ve belirsiz olanlar önce; olağan ifadeler katlanır. */
export function FindingList({ findings, fileId }: { findings: ImagingFinding[]; fileId?: string }) {
  const [showNormal, setShowNormal] = useState(false);
  // Her cümle kendi adım adım sayfasına açılır (#/cumle/<çalışma>/<sıra>): çalışmadaki aynı cümle bulunur.
  const studies = useImagingStudies();
  const refs = useMemo(() => (studies && fileId ? sentencesOf(studies, fileId) : []), [studies, fileId]);
  const stepsFor = (f: ImagingFinding) => {
    const r = refs.find((x) => x.finding.text === f.text && x.finding.section === f.section);
    return r ? () => go({ name: 'sentence', file: r.fileId, n: r.index + 1 }) : undefined;
  };
  const sorted = [...findings].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const flagged = sorted.filter((f) => f.status === 'abnormal' || f.status === 'uncertain');
  const unclear = findings.filter((f) => f.unclear).length;
  const normal = sorted.filter((f) => f.status === 'normal' || f.status === 'not-assessed');
  return (
    <div className="space-y-2">
      {flagged.length === 0 && (
        <p className="rounded-xl border border-accent/25 bg-accent/5 p-3 text-sm text-fg-muted">{unclear ? `Dikkat çeken bir cümle seçilmedi ama ${unclear} cümleyi uygulama anlayamadı; bunlar normal sayılmaz.` : 'Raporda dikkat çeken bir bulgu cümlesi bulunmadı.'}</p>
      )}
      {findings.some((f) => f.structure === 'brain') && (
        <button type="button" className="btn-primary w-full justify-center py-2.5 text-sm sm:w-auto" onClick={() => go({ name: 'brain' })} data-testid="report-brain-map">
          Beyin haritasında adım adım gör
        </button>
      )}
      <ul className="space-y-2">
        {flagged.map((f, i) => (
          <FindingItem key={`${f.text}-${i}`} f={f} onSteps={stepsFor(f)} />
        ))}
      </ul>
      {normal.length > 0 && (
        <>
          <button type="button" className="text-xs text-accent underline-offset-4 hover:underline" onClick={() => setShowNormal((v) => !v)} aria-expanded={showNormal}>
            {showNormal ? 'Olağan / değerlendirilemedi ifadelerini gizle' : unclear ? `${normal.length} olağan, değerlendirilemeyen ya da anlaşılamayan cümleyi göster` : `${normal.length} olağan, “izlenmedi” ya da “değerlendirilemedi” ifadesini göster`}
          </button>
          {showNormal && (
            <ul className="space-y-2">
              {normal.map((f, i) => (
                <FindingItem key={`${f.text}-${i}`} f={f} onSteps={stepsFor(f)} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
