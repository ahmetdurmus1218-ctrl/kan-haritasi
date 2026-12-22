import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRightIcon } from '../../components/icons';
import type { LabelBus } from './bus';
import { leader, placeBox, spaced } from './layout';
import type { LabelText } from './text';

interface Item extends LabelText {
  key: string;
}

/** Noktaya dokunma alanı (piksel); komşusu yakınsa küçülür. */
const HIT = 44;

/**
 * Modelin üstündeki noktalar: her biri gerçekten görünen bir yapıya bağlıdır ve onunla birlikte hareket eder. Yazı
 * yalnız dokunulan noktada açılır (ad + tek kısa cümle) ve organı en az örten boşluğa yerleşir.
 */
export function LabelOverlay({
  bus,
  epoch,
  text,
  onSelect,
  onOpen,
  selected,
  weight,
  viewport,
  cover,
  top,
  left = 0,
  max,
  visible,
  pin,
}: {
  bus: LabelBus;
  epoch: string;
  text: (key: string) => LabelText | null;
  /** Noktaya (ya da açık yazıya) dokunuldu: seç / seçimi kaldır. */
  onSelect: (key: string) => void;
  /** Verilirse açık yazı bir düğmedir ve yapının ayrıntısına götürür. */
  onOpen?: (key: string) => void;
  selected: string | null;
  /** Öncelik eki (basamağın konusu olan bölüm önce gelsin). */
  weight?: (key: string) => number;
  viewport: { width: number; height: number };
  cover: { right: number; bottom: number };
  /** Üst çubuk ve ölçek rayının altı (piksel). */
  top: number;
  /** Soldaki araç çubuğunun genişliği. */
  left?: number;
  max: number;
  visible: boolean;
  /** Sonuç kartının altı: noktalı çizgi buradan organa iner. */
  pin?: { x: number; y: number } | null;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [state, setState] = useState<'pending' | 'ready'>('pending');
  const dots = useRef(new Map<string, HTMLButtonElement>());
  const boxRef = useRef<HTMLButtonElement>(null);
  const lineRef = useRef<SVGPathElement>(null);
  const spot = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const live = useRef({ text, weight, max, selected, pin });
  live.current = { text, weight, max, selected, pin };
  const pinRef = useRef<SVGGElement>(null);
  const pinKey = useRef<string | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const words = selected ? text(selected) : null;
  const open: Item | null = selected && words ? { key: selected, ...words } : null;

  useEffect(() => {
    setItems([]);
    setState('pending');
    spot.current = null;
    bus.shown.clear();
  }, [bus, epoch]);

  const place = useCallback(() => {
    const el = boxRef.current;
    const a = live.current.selected ? bus.anchors.get(live.current.selected) : undefined;
    if (!el || !live.current.selected) spot.current = null;
    else if (!a) return;
    else {
      const area = { left: 12 + left, top: top + 4, right: viewport.width - cover.right - 12, bottom: viewport.height - cover.bottom - 8 };
      const size = { w: el.offsetWidth, h: el.offsetHeight };
      const others = itemsRef.current.flatMap((i) => {
        const o = bus.anchors.get(i.key);
        return o ? [{ key: i.key, x: o.sx, y: o.sy }] : [];
      });
      const p = placeBox({ key: a.key, x: a.sx, y: a.sy }, size, area, others, (x, y, w, h) => bus.covered(x / viewport.width, y / viewport.height, w / viewport.width, h / viewport.height));
      spot.current = { ...p, ...size };
      el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    }
    bus.redraw();
  }, [bus, viewport.width, viewport.height, cover.right, cover.bottom, top, left]);
  const placeRef = useRef(place);
  placeRef.current = place;

  useEffect(() => {
    bus.onScan = (found) => {
      const { text: tx, weight: wt, max: mx, selected: sel } = live.current;
      const old = new Set(itemsRef.current.map((i) => i.key));
      const next = found
        .map((a) => ({ a, t: tx(a.key) }))
        .filter((c): c is { a: (typeof found)[number]; t: LabelText } => !!c.t && (c.a.area >= 3 || c.a.key === sel))
        .map((c) => ({ key: c.a.key, x: c.a.sx, y: c.a.sy, t: c.t, s: Math.min(1, Math.sqrt(c.a.area) / 18) + (c.t.text ? 0.15 : 0) + (old.has(c.a.key) ? 0.12 : 0) + (wt?.(c.a.key) ?? 0) }))
        .sort((p, q) => q.s - p.s);
      // Aynı ad iki noktada yazılmaz (ör. sağ ve sol eş yapı)
      const names = new Set<string>();
      const unique = next.filter((c) => c.key === sel || (!names.has(c.t.name) && !!names.add(c.t.name)));
      const list: Item[] = spaced(unique, 30, mx, sel).map((c) => ({ key: c.key, ...c.t }));
      bus.shown = new Set(list.map((i) => i.key));
      // Kartın çizgisi: kartın altındaki en geniş görünür yüzey
      const p0 = live.current.pin;
      pinKey.current = p0 ? ([...found].filter((a) => a.sy > p0.y + 12).sort((a, b) => b.area - a.area)[0]?.key ?? null) : null;
      if (pinKey.current) bus.shown.add(pinKey.current);
      setState('ready');
      const same = list.length === itemsRef.current.length && list.every((i) => itemsRef.current.some((o) => o.key === i.key && o.text === i.text && o.name === i.name));
      if (same) placeRef.current();
      else setItems(list);
    };
    bus.onFrame = () => {
      const at: { el: HTMLButtonElement; x: number; y: number }[] = [];
      for (const it of itemsRef.current) {
        const el = dots.current.get(it.key);
        const a = bus.anchors.get(it.key);
        if (!el) continue;
        const on = !!a?.on;
        el.style.opacity = on ? '1' : '0';
        el.style.pointerEvents = on ? 'auto' : 'none';
        el.dataset.on = String(on);
        if (!a || !on) continue;
        el.dataset.ax = a.sx.toFixed(1);
        el.dataset.ay = a.sy.toFixed(1);
        at.push({ el, x: a.sx, y: a.sy });
      }
      for (const d of at) {
        let near = Infinity;
        for (const o of at) if (o !== d) near = Math.min(near, Math.hypot(o.x - d.x, o.y - d.y));
        const s = Math.max(24, Math.min(HIT, near));
        d.el.style.width = d.el.style.height = `${s.toFixed(0)}px`;
        d.el.style.transform = `translate(${(d.x - s / 2).toFixed(1)}px, ${(d.y - s / 2).toFixed(1)}px)`;
      }
      const el = boxRef.current;
      const line = lineRef.current;
      if (el && line) {
        const a = live.current.selected ? bus.anchors.get(live.current.selected) : undefined;
        const b = spot.current;
        const on = !!a?.on && !!b;
        // Yapı bir an gözden kaybolsa da (kan hücresi geçer, sahne döner) yazı yanıp sönmez; yalnız çizgisi kalkar
        el.style.opacity = b ? '1' : '0';
        el.style.pointerEvents = b ? 'auto' : 'none';
        line.style.opacity = on ? '0.85' : '0';
        if (a && b && on) {
          line.setAttribute('d', leader({ x: a.sx, y: a.sy }, b));
          // Hareketli yapı yazının altına girdiyse yazı yeniden yerleşir
          if (a.sx > b.x - 4 && a.sx < b.x + b.w + 4 && a.sy > b.y - 4 && a.sy < b.y + b.h + 4) placeRef.current();
        }
      }
      const g = pinRef.current;
      if (g) {
        const p0 = live.current.pin;
        const a = pinKey.current ? bus.anchors.get(pinKey.current) : undefined;
        g.style.opacity = p0 && a?.on ? '1' : '0';
        if (p0 && a) {
          const [path, dot] = g.children as unknown as [SVGPathElement, SVGCircleElement];
          path.setAttribute('d', `M${p0.x.toFixed(1)} ${p0.y.toFixed(1)}L${a.sx.toFixed(1)} ${a.sy.toFixed(1)}`);
          dot.setAttribute('cx', a.sx.toFixed(1));
          dot.setAttribute('cy', a.sy.toFixed(1));
        }
      }
      return false;
    };
    return () => {
      bus.onScan = null;
      bus.onFrame = null;
    };
  }, [bus]);

  useLayoutEffect(() => place(), [items, place, open?.key]);
  // Seçilen yapının noktası ekranda değilse yeniden taranır
  useEffect(() => {
    if (selected && !itemsRef.current.some((i) => i.key === selected)) bus.rescan();
  }, [bus, selected]);

  // Noktanın ya da yazının üstünden başlayan sürükleme ve iki parmak hareketi 3B sahneye geçer.
  const down = useRef<{ x: number; y: number } | null>(null);
  const forward = (e: ReactPointerEvent<HTMLButtonElement>) => {
    down.current = { x: e.clientX, y: e.clientY };
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const canvas = e.currentTarget.closest('[data-testid="explorer"]')?.querySelector('canvas');
    canvas?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, button: e.button, buttons: e.buttons, clientX: e.clientX, clientY: e.clientY }));
  };
  const dragged = (e: { clientX: number; clientY: number }) => {
    const d = down.current;
    down.current = null;
    return !!d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8;
  };

  return (
    <div
      className={`pointer-events-none absolute inset-0 z-10 overflow-hidden transition-opacity duration-300 ${visible ? 'opacity-100' : 'invisible opacity-0'}`}
      data-testid="labels"
      data-state={visible ? state : 'hidden'}
      data-count={items.length}
    >
      <svg className="absolute inset-0 h-full w-full text-fg" aria-hidden="true">
        <g ref={pinRef} style={{ opacity: 0 }} data-testid="result-line">
          <path fill="none" stroke="var(--kh-accent)" strokeWidth={1.6} strokeDasharray="2 5" strokeLinecap="round" />
          <circle r={4.5} fill="var(--kh-accent)" />
        </g>
        {open && <path ref={lineRef} fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinejoin="round" style={{ opacity: 0 }} />}
      </svg>
      {items.map((it) => {
        const on = selected === it.key;
        return (
          <button
            key={it.key}
            ref={(el) => void (el ? dots.current.set(it.key, el) : dots.current.delete(it.key))}
            type="button"
            data-testid="anchor-dot"
            data-key={it.key}
            aria-label={it.name}
            aria-expanded={on}
            onPointerDown={forward}
            onClick={(e) => !dragged(e) && onSelect(it.key)}
            className="group absolute left-0 top-0 flex touch-none items-center justify-center rounded-full"
            style={{ opacity: 0, width: HIT, height: HIT }}
          >
            <span aria-hidden="true" className={`block rounded-full bg-white transition-[width,height,box-shadow] duration-200 ${on ? 'h-[11px] w-[11px] shadow-[0_0_0_4px_var(--kh-accent),0_0_0_9px_color-mix(in_oklab,var(--kh-accent)_35%,transparent)]' : 'h-[8px] w-[8px] shadow-[0_0_0_3px_var(--kh-accent),0_0_0_4.5px_rgb(4_7_15/0.55)] group-hover:h-[10px] group-hover:w-[10px]'}`} />
          </button>
        );
      })}
      {open && (
        <button
          key={open.key}
          ref={boxRef}
          type="button"
          data-testid="anchor-label"
          data-key={open.key}
          onPointerDown={forward}
          onClick={(e) => {
            if (dragged(e)) return;
            if (onOpen) onOpen(open.key);
            else onSelect(open.key);
          }}
          aria-label={onOpen ? `${open.name}: ayrıntıyı aç` : `${open.name}: yazıyı kapat`}
          className="absolute left-0 top-0 flex min-h-[44px] w-max max-w-[min(14.5rem,62vw)] touch-none items-center gap-2 rounded-xl bg-ink-950/85 px-3 py-2 text-left text-[13px] leading-[1.35] text-fg-muted"
          style={{ opacity: 0 }}
        >
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold leading-[1.25] text-fg">{open.name}</span>
            {open.text && <span className="mt-0.5 block">{open.text}</span>}
          </span>
          {onOpen && <ChevronRightIcon size={15} className="shrink-0 text-fg-muted" />}
        </button>
      )}
    </div>
  );
}
