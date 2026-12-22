/**
 * "Bana anlat" ekranının ortak kabuğu (tahlil ve MR/BT anlatımı): üstte ilerleme, 3B sahne, tek yazı alanı,
 * altta tek büyük düğme. Yazıda sağa/sola kaydırma önceki/sonraki adımdır; "Sesli dinle" ekrandaki yazıyı okur.
 */
import { type ComponentProps, type ReactNode, type TouchEvent, Suspense, lazy, useEffect, useRef } from 'react';
import { useSpeech } from '../lib/speech';
import { type Route, go, hrefFor } from '../state/router';
import { ChevronLeftIcon, ChevronRightIcon, PauseIcon, PlayIcon, XIcon } from './icons';

const StoryStage = lazy(() => import('./StoryStage'));

export interface StoryShellProps {
  /** Konu kimliği; özet sayfasında boş. label: üstteki kısa yazı. */
  page: { id: string; label: string };
  step: number;
  forward: Route | null;
  backward: Route | null;
  close: Route;
  nextLabel: string;
  /** Büyük düğmenin altındaki ikinci seçenek. */
  extra?: { label: string; route: Route } | undefined;
  stage: ComponentProps<typeof StoryStage>;
  children: ReactNode;
}

export function StoryShell({ page, step, forward, backward, close, nextLabel, extra, stage, children }: StoryShellProps) {
  const text = useRef<HTMLDivElement>(null);
  const speech = useSpeech(`${page.id || 'ozet'}/${step}`);
  useEffect(() => {
    text.current?.scrollTo(0, 0);
    text.current?.focus({ preventScroll: true });
  }, [page.id, step]);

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
    <div className="flex h-full min-h-0 flex-col bg-ink-950" data-testid="story" data-topic={page.id} data-step={step}>
      <header className="flex shrink-0 items-center gap-3 px-3 pt-2">
        {backward ? (
          <a href={hrefFor(backward)} className="icon-btn h-11 w-11" aria-label="Geri">
            <ChevronLeftIcon size={20} />
          </a>
        ) : (
          <span className="w-2" />
        )}
        {page.id ? (
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="flex gap-1.5" role="img" aria-label={`Adım ${step} / 3`}>
              {[1, 2, 3].map((n) => (
                <i key={n} className={`h-1 w-5 rounded-full min-[380px]:w-7 ${n <= step ? 'bg-accent' : 'bg-ink-600'}`} />
              ))}
            </span>
            <span className="truncate text-sm text-fg-muted">
              {page.label}
            </span>
          </div>
        ) : (
          <h1 className="min-w-0 flex-1 truncate text-[16px] font-semibold">{page.label}</h1>
        )}
        <button type="button" className="icon-btn h-11 w-11" aria-label="Kapat" onClick={() => go(close)}>
          <XIcon size={18} />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col side:flex-row">
        <div className={`min-h-0 shrink-0 side:h-auto side:flex-1 ${stageHidden ? 'hidden side:block' : page.id ? 'h-[42%]' : 'h-[38%]'}`}>
          <Suspense fallback={null}>
            <StoryStage {...stage} />
          </Suspense>
        </div>
        <section className="flex min-h-0 flex-1 flex-col side:max-w-[min(30rem,48vw)] side:border-l side:border-ink-700">
          <div ref={text} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-3 outline-none lg:px-8 lg:pt-6" onTouchStart={touchStart} onTouchEnd={touchEnd} data-testid="story-text">
            {children}
          </div>
          <footer className="safe-bottom shrink-0">
            <div className="px-5 pb-3 pt-2 lg:px-8">
            {forward && (
              <a href={hrefFor(forward)} className="btn-primary min-h-14 w-full rounded-full text-[17px]" data-testid="story-next">
                {nextLabel}
                <ChevronRightIcon size={18} />
              </a>
            )}
            <div className="mt-2 flex gap-2">
              {speech.shown && (
                <button type="button" className="btn-ghost min-h-12 flex-1 rounded-full" aria-pressed={speech.speaking} onClick={() => (speech.speaking ? speech.stop() : void speech.speak(spoken()))} data-testid="story-listen">
                  {speech.speaking ? <PauseIcon size={16} /> : <PlayIcon size={16} />} {speech.speaking ? 'Durdur' : 'Sesli dinle'}
                </button>
              )}
              {extra && (
                <a href={hrefFor(extra.route)} className="btn-ghost min-h-12 flex-1 rounded-full">
                  {extra.label}
                </a>
              )}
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


export const Title = ({ children }: { children: ReactNode }) => (
  <h2 className="text-[27px] font-semibold leading-[1.18] tracking-tight [text-wrap:balance]" data-say="" data-testid="story-title">
    {children}
  </h2>
);
export const Body = ({ children }: { children: ReactNode }) => (
  <p className="mt-3 text-[17px] leading-relaxed text-fg-muted" data-say="">
    {children}
  </p>
);

/** 3. adım: hekime sorular ve beklenmeyecek belirtiler. */
export function AskAndUrgent({ ask, urgentSigns, children }: { ask: string[]; urgentSigns: string; children?: ReactNode }) {
  return (
    <>
      <Title>Doktoruna bunları sorabilirsin</Title>
      <ul className="mt-4 space-y-2.5">
        {ask.map((q) => (
          <li key={q} className="rounded-2xl border border-ink-600 px-4 py-3.5 text-[17px] leading-snug" data-say="">
            {q}
          </li>
        ))}
      </ul>
      <h3 className="mt-6 text-[19px] font-semibold" data-say="">
        Beklemeden başvur
      </h3>
      <p className="mt-1.5 text-[17px] leading-relaxed text-fg-muted" data-say="">
        {urgentSigns} hemen bir sağlık kuruluşuna git ya da 112’yi ara.
      </p>
      {children}
      <p className="mt-5 text-[13px] leading-relaxed text-fg-muted">İlaçlarını kendi başına bırakma ya da değiştirme. Bu anlatım geneldir; kararı hekimin verir.</p>
    </>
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
