import { type ReactNode, type Ref, useEffect, useRef, useState } from 'react';
import type { SkinMode } from '../anatomy/BodyScene';
import { HIGHLIGHT, highlightColor } from '../anatomy/palette';
import { setLook, useLook } from '../anatomy/surface';
import { ChevronRightIcon, MinimizeIcon, RotateCcwIcon, XIcon, ZoomInIcon, ZoomOutIcon } from '../components/icons';

/** Küçük, aralıklı büyük harf etiket (bilimsel etiket dili). */
export function Caps({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`font-mono text-[10.5px] tracking-[0.18em] uppercase ${className}`}>{children}</span>;
}

export interface Crumb {
  label: string;
  onClick?: () => void;
}

export function Breadcrumb({ items, accent }: { items: Crumb[]; accent: string }) {
  // Her seviye görünür (telefonda tek satır, yatay kaydırılır ve son seviye görünür kalır); üst seviyeler tıklanabilir.
  const ref = useRef<HTMLElement>(null);
  const key = items.map((c) => c.label).join('/');
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [key]);
  return (
    <nav ref={ref} aria-label="Keşif seviyesi" className="pointer-events-auto flex min-w-0 items-center gap-x-1.5 gap-y-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none] md:flex-wrap md:overflow-visible md:whitespace-normal">
      {items.map((c, i) => {
        const last = i === items.length - 1;
        return (
          <span key={`${i}-${c.label}`} className="flex shrink-0 items-center gap-1.5">
            {i > 0 && <span className="font-mono text-[10.5px] text-fg-faint">/</span>}
            {c.onClick && !last ? (
              <button type="button" onClick={c.onClick} className="min-h-[28px] rounded-sm text-fg-muted transition hover:text-fg">
                <Caps>{c.label}</Caps>
              </button>
            ) : (
              <span aria-current={last ? 'location' : undefined} style={last ? { color: accent } : undefined} className={last ? '' : 'text-fg-muted'}>
                <Caps>{c.label}</Caps>
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

export type ViewName = 'front' | 'back' | 'left' | 'right';

export function ViewControls({ onView, onZoom, onReset }: { onView: (v: ViewName) => void; onZoom: (dir: 1 | -1) => void; onReset: () => void }) {
  const views: [ViewName, string][] = [
    ['front', 'Ön'],
    ['back', 'Arka'],
    ['left', 'Sol'],
    ['right', 'Sağ'],
  ];
  return (
    <div className="pointer-events-auto flex items-center gap-0.5 rounded-full border border-ink-600/60 bg-ink-950/70 p-1 backdrop-blur" role="toolbar" aria-label="Kamera">
      {views.map(([v, label]) => (
        <button key={v} type="button" onClick={() => onView(v)} className="rounded-full px-2.5 py-1.5 text-fg-muted transition hover:bg-ink-700 hover:text-fg" aria-label={`${label} görünüm`}>
          <Caps>{label}</Caps>
        </button>
      ))}
      <span className="mx-1 h-4 w-px bg-ink-600" aria-hidden="true" />
      <button type="button" className="icon-btn h-8 w-8 rounded-full" onClick={() => onZoom(1)} aria-label="Yakınlaştır">
        <ZoomInIcon size={16} />
      </button>
      <button type="button" className="icon-btn h-8 w-8 rounded-full" onClick={() => onZoom(-1)} aria-label="Uzaklaştır">
        <ZoomOutIcon size={16} />
      </button>
      <button type="button" className="icon-btn h-8 w-8 rounded-full" onClick={onReset} aria-label="Kamerayı sıfırla">
        <RotateCcwIcon size={16} />
      </button>
    </div>
  );
}

export interface Layers {
  skin: SkinMode;
  muscles: boolean;
  skeleton: boolean;
  cardio: boolean;
  organs: boolean;
  respiratory: boolean;
  nervous: boolean;
}

export const DEFAULT_LAYERS: Layers = { skin: 'xray', muscles: false, skeleton: true, cardio: true, organs: true, respiratory: true, nervous: true };

const LAYER_ROWS: { key: Exclude<keyof Layers, 'skin'>; label: string; note?: string }[] = [
  { key: 'muscles', label: 'Kaslar', note: '+4 MB' },
  { key: 'skeleton', label: 'İskelet' },
  { key: 'cardio', label: 'Kalp ve damarlar' },
  { key: 'respiratory', label: 'Solunum' },
  { key: 'organs', label: 'İç organlar' },
  { key: 'nervous', label: 'Sinir sistemi' },
];

/** Görünüm: gerçekçi (ıslak doku, ışık) ya da atlas (bölümler ayırt edici renklerde); yüzey ayrıntısı. */
function LookPicker() {
  const { look, quality } = useLook();
  return (
    <>
      <p className="mb-1.5 text-xs text-fg-muted">Görünüm</p>
      <div className="mb-2 grid grid-cols-2 gap-1 rounded-xl bg-ink-800 p-1" role="radiogroup" aria-label="Görünüm">
        {(
          [
            ['real', 'Gerçekçi'],
            ['atlas', 'Atlas renkleri'],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={look === m}
            onClick={() => setLook({ look: m })}
            className={`rounded-lg py-1.5 text-xs transition ${look === m ? 'bg-ink-600 text-fg' : 'text-fg-muted hover:text-fg'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {look === 'real' && (
        <label className="mb-4 flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-ink-800">
          <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent)]" checked={quality === 'high'} onChange={(e) => setLook({ quality: e.target.checked ? 'high' : 'lite' })} />
          <span className="flex-1">Yüzey ayrıntısı</span>
          <Caps className="text-[9px] text-fg-faint">{quality === 'high' ? 'Açık' : 'Hafif'}</Caps>
        </label>
      )}
      {look === 'atlas' && <div className="mb-4" />}
    </>
  );
}

/** Katman seçimleri: masaüstü menüsünde ve telefondaki Görünüm sayfasında ortak. */
export function LayersFields({ layers, onChange, packs }: { layers: Layers; onChange: (l: Layers) => void; packs?: { active: number; onOpen: () => void } | undefined }) {
  return (
    <>
      <p className="mb-1.5 text-xs text-fg-muted">Deri</p>
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-ink-800 p-1" role="radiogroup" aria-label="Deri">
        {(
          [
            ['xray', 'Röntgen'],
            ['solid', 'Opak'],
            ['hidden', 'Gizli'],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={layers.skin === m}
            onClick={() => onChange({ ...layers, skin: m })}
            className={`rounded-lg py-1.5 text-xs transition ${layers.skin === m ? 'bg-ink-600 text-fg' : 'text-fg-muted hover:text-fg'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <LookPicker />
      <ul className="space-y-1">
        {LAYER_ROWS.map((row) => {
          const disabled = false;
          const on = layers[row.key];
          return (
            <li key={row.key}>
              <label className={`flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm ${disabled ? 'opacity-50' : 'cursor-pointer hover:bg-ink-800'}`}>
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--color-accent)]"
                  checked={on}
                  disabled={disabled}
                  onChange={(e) => onChange({ ...layers, [row.key]: e.target.checked })}
                />
                <span className="flex-1">{row.label}</span>
                {row.note && <Caps className="text-[9px] text-fg-faint">{row.note}</Caps>}
              </label>
            </li>
          );
        })}
      </ul>
      {packs && (
        <button type="button" className="mt-3 w-full rounded-lg border border-ink-600/70 px-2 py-2 text-left text-xs text-fg-muted transition hover:text-fg" onClick={packs.onOpen}>
          <span className="block text-fg">Ayrıntılı anatomi paketleri →</span>
          {packs.active ? `${packs.active} paket açık` : 'Kaslar, eklemler, sinirler, damarlar, lenf, baş-boyun'}
        </button>
      )}
    </>
  );
}

export function LayersMenu({ layers, onChange, onClose, packs }: { layers: Layers; onChange: (l: Layers) => void; onClose: () => void; packs?: { active: number; onOpen: () => void } }) {
  return (
    <div className="pointer-events-auto w-64 rounded-2xl border border-ink-600/70 bg-ink-950/92 p-4 shadow-2xl backdrop-blur" role="dialog" aria-label="Katmanlar">
      <div className="mb-3 flex items-center justify-between">
        <Caps className="text-fg-faint">Katmanlar</Caps>
        <button type="button" className="icon-btn h-7 w-7" onClick={onClose} aria-label="Kapat">
          <XIcon size={14} />
        </button>
      </div>
      <LayersFields layers={layers} onChange={onChange} packs={packs} />
    </div>
  );
}

/** İmleci izleyen küçük etiket; içerik ve konum ref ile güncellenir (her harekette React çizimi yok). */
export function Tooltip({ ref }: { ref: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      className="pointer-events-none absolute left-0 top-0 z-30 hidden max-w-[260px] rounded-lg border border-ink-600/70 bg-ink-950/90 px-2.5 py-1.5 text-xs text-fg shadow-xl backdrop-blur"
      role="status"
      aria-live="off"
    />
  );
}

export function Legend() {
  return (
    <div className="space-y-2 text-[11px] text-fg-muted">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: HIGHLIGHT.high }} /> Yüksek sonuçla ilişkili
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: HIGHLIGHT.low }} /> Düşük sonuçla ilişkili
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: HIGHLIGHT.mixed }} /> İkisi birden
        </span>
      </div>
      <div className="flex items-center gap-2">
        <span className="flex gap-0.5">
          {[1, 2, 3].map((n) => (
            <span key={n} className="h-2 w-4 rounded-sm" style={{ background: highlightColor('high', n), opacity: 0.45 + n * 0.18 }} />
          ))}
        </span>
        Parlaklık ve nabız: sapmanın derecesi (hafif → orta → belirgin)
      </div>
    </div>
  );
}

export function LoadingLine({ progress, label }: { progress: number; label: string }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20" aria-live="polite">
      <div className="h-px w-full bg-ink-700">
        <div className="h-px bg-accent transition-[width] duration-300" style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      <div className="px-4 pt-2 text-right md:px-6">
        <Caps className="text-fg-faint">
          {label} · %{Math.round(progress * 100)}
        </Caps>
      </div>
    </div>
  );
}

/**
 * Bilgi paneli: masaüstünde sağda saydam bir sütun, mobilde alttan açılan sayfa.
 * `onSize` panelin kapattığı alanı bildirir (kamera nesneyi görünür alana kaydırır).
 */
export function ContextSheet({
  children,
  onSize,
  label,
  onClose,
  peek = false,
  expandNonce = 0,
  summary,
  startOpen = false,
}: {
  children: ReactNode;
  onSize: (cover: { right: number; bottom: number }) => void;
  label: string;
  onClose?: () => void;
  /** Bilgi bulutu açık: mobilde panel kapanır (bulut yeter). */
  peek?: boolean;
  /** Değiştikçe (0 dışında) panel genişletilir (ör. buluttaki "Ayrıntılar"). */
  expandNonce?: number;
  /** Mobilde panel kapalıyken alttaki küçük düğmede görünen kısa başlık. */
  summary?: string;
  /** Mobilde yarı açık başla (ör. simülasyon denetimleri); varsayılan kapalı: ekranda yalnızca model. */
  startOpen?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  // Mobil: kapalı (yalnızca küçük düğme) → yarım → tam. Masaüstünde panel her zaman sağda açıktır.
  const [mobile, setMobile] = useState<'closed' | 'half' | 'full'>(startOpen ? 'half' : 'closed');
  const expanded = mobile === 'full';
  const setExpanded = (fn: (v: boolean) => boolean) => setMobile((m) => (fn(m === 'full') ? 'full' : 'half'));
  useEffect(() => {
    if (expandNonce) setMobile('full');
  }, [expandNonce]);
  useEffect(() => {
    if (peek) setMobile('closed');
  }, [peek]);
  const onSizeRef = useRef(onSize);
  onSizeRef.current = onSize;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const report = () => {
      const r = el.getBoundingClientRect();
      const desktop = window.matchMedia('(min-width: 1024px)').matches;
      onSizeRef.current(desktop ? { right: r.width, bottom: 0 } : { right: 0, bottom: Math.min(r.height, window.innerHeight * 0.5) });
    };
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => {
      ro.disconnect();
      onSizeRef.current({ right: 0, bottom: 0 });
    };
  }, []);

  return (
    <>
      {/* Mobil: panel kapalıyken yalnızca küçük bir düğme; model ekranın tamamını kullanır. */}
      {mobile === 'closed' && !peek && (
        <button
          type="button"
          onClick={() => setMobile('half')}
          aria-label={`${label}: aç`}
          className="pointer-events-auto absolute bottom-3 left-1/2 z-10 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-ink-600/70 bg-ink-950/80 px-4 py-2 text-xs text-fg-muted shadow-lg backdrop-blur-md transition hover:text-fg lg:hidden"
        >
          <span aria-hidden="true" className="text-[var(--kh-accent)]">
            <ChevronRightIcon size={14} className="-rotate-90" />
          </span>
          <span className="truncate">{summary ?? 'Bilgi'}</span>
          <Caps className="shrink-0 text-[10px] text-fg-faint">Ayrıntılar</Caps>
        </button>
      )}
      <aside
        ref={ref}
        aria-label={label}
        className={`pointer-events-auto absolute inset-x-0 bottom-0 z-10 flex-col overflow-hidden rounded-t-3xl border-t border-ink-600/60 bg-ink-950/90 backdrop-blur-md transition-[max-height] duration-300 lg:inset-x-auto lg:bottom-0 lg:right-0 lg:top-0 lg:flex lg:max-h-none lg:w-[420px] lg:rounded-none lg:border-l lg:border-t-0 lg:bg-gradient-to-l lg:from-ink-950 lg:via-ink-950/92 lg:to-ink-950/40 ${
          mobile === 'closed' ? 'hidden' : 'flex'
        } ${expanded ? 'max-h-[80%]' : 'max-h-[42%]'}`}
      >
        <div className="flex items-center justify-center pt-2 lg:hidden">
          <button
            type="button"
            className="flex h-6 w-16 items-center justify-center"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Paneli küçült' : 'Paneli genişlet'}
            aria-expanded={expanded}
          >
            <span className="h-1 w-10 rounded-full bg-ink-500" />
          </button>
        </div>
        {/* Mobilde kapat: panel gizlenir, model yeniden tüm ekranı kullanır. Masaüstünde bir üst seviyeye çıkar. */}
        <button type="button" className="icon-btn absolute right-3 top-3 z-10 lg:hidden" onClick={() => setMobile('closed')} aria-label="Paneli kapat">
          <XIcon size={16} />
        </button>
        {onClose && (
          <button type="button" className="icon-btn absolute right-5 top-5 z-10 hidden lg:flex" onClick={onClose} aria-label="Kapat">
            {expanded ? <MinimizeIcon size={16} /> : <XIcon size={16} />}
          </button>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-2 lg:px-9 lg:pb-10 lg:pt-24">{children}</div>
      </aside>
    </>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, accent }: { tabs: [T, string][]; value: T; onChange: (t: T) => void; accent: string }) {
  return (
    <div className="-mx-1 flex gap-4 overflow-x-auto border-b border-ink-700 px-1" role="tablist">
      {tabs.map(([t, label]) => (
        <button
          key={t}
          type="button"
          role="tab"
          aria-selected={value === t}
          onClick={() => onChange(t)}
          className={`relative shrink-0 pb-2.5 pt-1 transition ${value === t ? 'text-fg' : 'text-fg-faint hover:text-fg-muted'}`}
        >
          <Caps>{label}</Caps>
          {value === t && <span className="absolute inset-x-0 -bottom-px h-px" style={{ background: accent }} />}
        </button>
      ))}
    </div>
  );
}

export function EnterButton({ onClick, label = 'Daha derine in', accent }: { onClick: () => void; label?: string; accent: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center justify-between rounded-full border px-5 py-3 text-left transition hover:bg-white/5"
      style={{ borderColor: `${accent}66` }}
    >
      <Caps className="text-fg">{label}</Caps>
      <span className="transition group-hover:translate-x-1" style={{ color: accent }}>
        <ChevronRightIcon size={18} />
      </span>
    </button>
  );
}
