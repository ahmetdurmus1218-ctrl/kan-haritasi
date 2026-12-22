import type { RefObject } from 'react';
import { type RailNode, formatSize } from './scale';

/** Ölçek rayı: Vücut 1,7 m · Organ 12 cm · Kas lifi 0,1 mm · Hücre 0,02 mm. İmleç, dalış sürerken kesintisiz ilerler. */
export function ScaleRail({ nodes, at, markerRef, fillRef, disabled, onSelect }: { nodes: RailNode[]; at: number; markerRef: RefObject<HTMLSpanElement | null>; fillRef: RefObject<HTMLSpanElement | null>; disabled: boolean; onSelect: (n: RailNode) => void }) {
  const last = Math.max(1, nodes.length - 1);
  return (
    <nav aria-label="Ölçek" data-testid="scale-rail" data-at={nodes[at]?.key} className="pointer-events-auto relative w-full max-w-[27rem]">
      <span aria-hidden="true" className="absolute left-2 right-2 top-[14px] h-[2px] rounded bg-ink-600" />
      <span aria-hidden="true" className="absolute left-2 right-2 top-[14px] h-[2px]">
        <span ref={fillRef} className="block h-full rounded bg-[var(--kh-accent)]" style={{ width: `${(at / last) * 100}%` }} />
        <span ref={markerRef} data-testid="scale-marker" className="absolute top-1/2 h-[15px] w-[15px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--kh-accent)] shadow-[0_0_0_3px_color-mix(in_oklab,var(--kh-accent)_30%,transparent)]" style={{ left: `${(at / last) * 100}%` }} />
      </span>
      <ol className="relative mx-2 h-[52px]">
        {nodes.map((n, i) => {
          const edge = i === 0 ? 'left' : i === last ? 'right' : 'center';
          return (
            <li key={n.key} className="absolute top-0" style={{ left: `${(i / last) * 100}%`, transform: edge === 'center' ? 'translateX(-50%)' : edge === 'right' ? 'translateX(calc(-100% + 8px))' : 'translateX(-8px)', textAlign: edge }}>
              <button
                type="button"
                disabled={disabled || i === at || !n.to}
                onClick={() => onSelect(n)}
                aria-current={i === at ? 'step' : undefined}
                data-scale={n.key}
                className={`block min-h-[52px] min-w-[44px] pt-[9px] text-[12px] leading-[1.3] ${i === at ? 'font-semibold text-fg' : 'text-fg-muted enabled:hover:text-fg'}`}
                style={{ textAlign: edge }}
              >
                <span aria-hidden="true" className={`mb-1 block h-[11px] w-[11px] rounded-full border-2 ${edge === 'left' ? 'ml-[2.5px]' : edge === 'right' ? 'ml-auto mr-[2.5px]' : 'mx-auto'} ${i <= at ? 'border-[var(--kh-accent)] bg-[var(--kh-accent)]' : 'border-ink-500 bg-ink-950'}`} />
                <span className="block max-w-[6rem] truncate">{n.label}</span>
                <span className="block whitespace-nowrap font-normal text-fg-muted">{formatSize(n.size)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
