import type { LabObservation } from '@kh/analysis';
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from '../../components/icons';
import { formatDate } from '../../lib/format';
import { labColor, labStyle } from '../../lib/tone';

/** Değerin çubuktaki yeri (0–1): aralık ortada durur, tek sınırlı aralıkta sınırın çevresi gösterilir. */
export function rangeBar(l: Pick<LabObservation, 'value' | 'refMin' | 'refMax'>): { from: number; to: number; at: number } | null {
  const { value, refMin, refMax } = l;
  if (refMin === undefined && refMax === undefined) return null;
  const clamp = (x: number) => Math.min(0.98, Math.max(0.02, x));
  if (refMin !== undefined && refMax !== undefined) {
    if (refMax <= refMin) return null;
    const span = refMax - refMin;
    // Aralık çubuğun ortadaki %56'sı
    const at = 0.22 + ((value - refMin) / span) * 0.56;
    return { from: 0.22, to: 0.78, at: clamp(at) };
  }
  if (refMax !== undefined) return { from: 0, to: 0.6, at: clamp(refMax > 0 ? (value / refMax) * 0.6 : 0.3) };
  return { from: 0.4, to: 1, at: clamp(refMin! > 0 ? (value / refMin!) * 0.4 : 0.7) };
}

export function resultHeadline(l: LabObservation): string {
  if (l.critical) return 'Bu değer acil değerlendirme gerektirebilir';
  if (l.status === 'high') return 'Değerin rapordaki aralığın üstünde';
  if (l.status === 'low') return 'Değerin rapordaki aralığın altında';
  if (l.status === 'unknown') return 'Raporda aralık belirtilmemiş';
  return l.refSource === 'report' ? 'Değerin rapordaki aralıkta' : 'Değerin referans aralığında';
}

const num = (x: number) => x.toLocaleString('tr-TR', { maximumFractionDigits: 3 });

/** Kişinin gerçek sonucu, ilişkili olduğu organın üstünde (yalnız gerçek değer varken; tanı değildir). */
export function ResultCard({ labs, index, onIndex, onOpen, onClose }: { labs: LabObservation[]; index: number; onIndex: (i: number) => void; onOpen: (l: LabObservation) => void; onClose: () => void }) {
  const l = labs[Math.min(index, labs.length - 1)]!;
  const st = labStyle(l);
  const color = labColor(l);
  const normal = l.status === 'normal';
  const bar = rangeBar(l);
  return (
    <section aria-label="Sonucun" data-testid="result-card" data-test={l.testKey} data-status={l.status} className="pointer-events-auto w-[min(18rem,calc(100vw-2rem))] rounded-2xl border bg-ink-950/85 pb-2 text-center" style={{ borderColor: normal ? 'color-mix(in oklab, var(--kh-accent) 55%, transparent)' : color }}>
      <div className="flex items-center">
        {labs.length > 1 && <button type="button" className="flex h-11 w-9 shrink-0 items-center justify-center text-fg-muted hover:text-fg" aria-label="Önceki sonuç" onClick={() => onIndex((index - 1 + labs.length) % labs.length)}><ChevronLeftIcon size={15} /></button>}
        <span className={`min-w-0 flex-1 text-[13px] leading-tight text-fg-muted ${labs.length > 1 ? '' : 'pl-11'}`}>
          <span className="text-fg">Sonucun:</span> {l.name}
          {labs.length > 1 && <span className="whitespace-nowrap"> · {index + 1}/{labs.length}</span>}
        </span>
        {labs.length > 1 && <button type="button" className="flex h-11 w-9 shrink-0 items-center justify-center text-fg-muted hover:text-fg" aria-label="Sonraki sonuç" onClick={() => onIndex((index + 1) % labs.length)}><ChevronRightIcon size={15} /></button>}
        <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center text-fg-muted hover:text-fg" aria-label="Sonucu küçült" onClick={onClose}><XIcon size={15} /></button>
      </div>
      <button type="button" className="block w-full px-4 text-center" onClick={() => onOpen(l)} data-testid="result-open">
        <span className="block leading-none text-fg"><span className={`text-[26px] font-semibold tabular-nums ${st.direction ? st.text : ''}`}>{num(l.value)}</span> <span className="text-[13px] text-fg-muted">{l.unit}</span></span>
        {bar && (
          <span className="relative mt-2 block h-[7px] rounded bg-ink-600" aria-hidden="true">
            <span className="absolute inset-y-0 rounded" style={{ left: `${bar.from * 100}%`, width: `${(bar.to - bar.from) * 100}%`, background: 'color-mix(in oklab, var(--kh-accent) 80%, transparent)' }} />
            <span className="absolute top-1/2 h-[13px] w-[13px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink-950 bg-white" style={{ left: `${bar.at * 100}%` }} />
          </span>
        )}
        <span className="mt-1 block text-[12px] text-fg-muted">
          {bar && <>Aralık {l.refMin !== undefined && l.refMax !== undefined ? `${num(l.refMin)}–${num(l.refMax)}` : l.refMax !== undefined ? `≤ ${num(l.refMax)}` : `≥ ${num(l.refMin!)}`} · </>}{formatDate(l.date)}
        </span>
        <span className={`block text-[13px] font-medium ${st.direction ? st.text : 'text-fg'}`}>{resultHeadline(l)}</span>
        <span className="block text-[12px] text-fg-muted">Tek başına tanı koydurmaz.</span>
      </button>
    </section>
  );
}
