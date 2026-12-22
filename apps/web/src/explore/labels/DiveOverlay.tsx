import type { RefObject } from 'react';

/** Dalış sürerken altta: büyütme sayacı ve nereden geçildiğini anlatan tek cümle. */
export function DiveOverlay({ dir, title, text, counterRef, touch }: { dir: 'in' | 'out'; title: string; text: string; counterRef: RefObject<HTMLSpanElement | null>; touch: boolean }) {
  return (
    <div className="kh-fade-in pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-ink-950 via-ink-950/80 to-transparent px-5 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-24 lg:right-auto lg:max-w-[34rem] lg:bg-none lg:px-8 lg:pb-12" data-testid="dive-overlay" data-dir={dir} role="status" aria-live="polite">
      <p className="text-[14px] text-fg-muted">{dir === 'in' ? 'Dalıyorsun' : 'Geri çıkıyorsun'}: <span className="text-fg">{title}</span></p>
      <p className="mt-1 flex items-baseline gap-3">
        <span ref={counterRef} data-testid="dive-zoom" className="text-[44px] font-semibold leading-none tracking-tight text-fg tabular-nums">×1</span>
        <span className="text-[14px] text-fg-muted">büyütme · yaklaşık</span>
      </p>
      <p className="mt-3 text-[16px] leading-relaxed text-fg">{text}</p>
      {touch && dir === 'in' && <p className="mt-2 text-[13px] text-fg-muted">Geri çıkmak için iki parmağını kapat.</p>}
    </div>
  );
}
