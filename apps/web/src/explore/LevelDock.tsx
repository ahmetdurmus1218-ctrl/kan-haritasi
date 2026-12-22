import { layerLabel } from './organTours';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { StagePersonal } from '@kh/analysis';
import { ChevronRightIcon, XIcon } from '../components/icons';
import { LabRow } from '../screens/organ/common';
import { SourceBadge } from '../components/evidence';
import { LEVEL_TR, type LevelAction, type LevelView } from './interiorNav';
import { Caps } from './ui';

/** Panel yanda durur: masaüstü ya da yatay tutulan telefon (styles.css `side` değişkeni ile aynı koşul). */
const SIDE_DOCK = '(min-width: 1024px), (orientation: landscape) and (max-height: 520px) and (min-width: 600px)';

/**
 * Bulunulan seviyenin paneli: kısa başlık, en çok iki satır açıklama, tek ana düğme (içine dal) ve YALNIZCA bu
 * seviyenin diğer eylemleri. "Geri" üst çubuktadır. Anatomik ağacın tamamı hiçbir zaman listelenmez. Telefonda
 * altta (ekranın en fazla ~%44'ü), masaüstünde sağda durur; kapladığı alan 3B kadraja bildirilir ki model
 * panelin arkasında kalmasın.
 */
export function LevelDock({
  view,
  actions,
  onAction,
  accent,
  onSize,
  personal,
  label,
  busy,
  diving,
  picked,
  onUnpick,
  headline,
  timeline,
  hint,
  note,
  personal3D,
  view2,
}: {
  view: LevelView;
  /** "Geri" dışındaki eylemler. */
  actions: LevelAction[];
  onAction: (a: LevelAction) => void;
  accent: string;
  onSize: (cover: { right: number; bottom: number }) => void;
  personal: StagePersonal | null;
  /** "Eğitimsel · Temsili anatomi" ya da organ düzeyinde kişisel 3B etiketi. */
  label: string;
  /** Kamera/sahne geçişi sürüyor. */
  busy: boolean;
  /** Dalış anlatımı ekranda: panel yerini korur ama görünmez. */
  diving: boolean;
  picked?: { name: string; text: string } | null;
  onUnpick?: () => void;
  /** Zaman çubuğunda gezinirken bölümün başlığı ve cümlesi. */
  headline?: { title: string; text: string } | null;
  timeline?: ReactNode;
  hint?: string | null;
  note?: ReactNode;
  /** Organ gerçek kişisel bölütlemeden geliyorsa: etiket, yapılar (hacimle) ve gerçek görüntüye dönüş. */
  personal3D?: { label: string; detail: string; onOpen?: () => void } | null;
  /** Gerçek modelin kesiti ile hareketli şematik iç sahne arasında geçiş (yalnız gerçek modeli olan organlarda). */
  view2?: { schematic: boolean; onToggle: () => void } | null;
}) {
  const ref = useRef<HTMLElement>(null);
  const [more, setMore] = useState(false);
  const { def, idx, stage, level } = view;
  useEffect(() => setMore(false), [def.organId, idx]);
  const onSizeRef = useRef(onSize);
  onSizeRef.current = onSize;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const report = () => {
      const r = el.getBoundingClientRect();
      const desktop = window.matchMedia(SIDE_DOCK).matches;
      onSizeRef.current(desktop ? { right: r.width, bottom: 0 } : { right: 0, bottom: r.height });
    };
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    window.addEventListener('resize', report);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', report);
      onSizeRef.current({ right: 0, bottom: 0 });
    };
  }, []);

  // Ana düğme: derine dalış; o yoksa ilerleme, o da yoksa bu seviyenin birincil eylemi
  const main = actions.find((a) => a.id === 'wall' || a.id === 'deeper') ?? actions.find((a) => a.id === 'forward') ?? actions.find((a) => a.primary && a.to) ?? actions.find((a) => a.to);
  const rest = actions.filter((a) => a !== main);
  const long = stage.text.length > 105;

  return (
    <aside
      ref={ref}
      aria-label="Seviye paneli"
      data-testid="level-dock"
      data-level={level}
      data-stage={stage.id}
      aria-hidden={diving || undefined}
      className={`absolute inset-x-0 bottom-0 z-20 flex max-h-[46%] flex-col overflow-hidden bg-gradient-to-t from-ink-950 from-75% to-ink-950/0 pb-[env(safe-area-inset-bottom)] transition-opacity duration-300 side:inset-x-auto side:right-0 side:top-0 side:max-h-none side:w-[min(380px,42vw)] side:border-l side:border-ink-600/60 side:bg-ink-950/90 side:bg-none side:pt-6 side:backdrop-blur-md ${diving ? 'pointer-events-none opacity-0' : 'pointer-events-auto'}`}
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-7 side:px-7 side:pt-3">
        <Caps className="hidden text-[10.5px] text-fg-faint side:block">
          <span style={{ color: accent }}>{LEVEL_TR[level]}</span> · {def.name} · {idx + 1} / {def.stages.length}
        </Caps>
        <h2 className="text-[21px] font-semibold leading-tight tracking-tight text-fg side:mt-2 side:text-2xl" data-testid="level-title">
          {headline?.title ?? stage.title}
        </h2>
        {picked ? (
          <div className="mt-1.5 flex items-start gap-1" data-testid="picked-info" role="status">
            <p className="min-w-0 flex-1 text-[14px] leading-relaxed text-fg-muted"><span className="font-semibold text-fg">{picked.name}: </span>{picked.text}</p>
            {onUnpick && <button type="button" className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center text-fg-muted hover:text-fg" aria-label="Seçimi kaldır" onClick={onUnpick}><XIcon size={16} /></button>}
          </div>
        ) : (
          <>
            <p className={`mt-1 text-[14px] leading-relaxed text-fg-muted ${more ? '' : 'line-clamp-2 side:line-clamp-none'}`} data-testid="level-text">
              {headline?.text ?? stage.text}
            </p>
            {!headline && long && !more && (
              <button type="button" className="min-h-8 text-[13px] text-accent side:hidden" onClick={() => setMore(true)}>
                Devamı
              </button>
            )}
            {hint && <p className="mt-1 text-[13px] text-fg-muted">{hint}</p>}
          </>
        )}
        {timeline}
        {note}
        {personal3D && (level === 'interior' || level === 'region') && (
          <div className="mt-2 space-y-1 rounded-xl border border-[#a78bfa]/40 p-2.5" data-testid="interior-personal-3d">
            <div className="flex flex-wrap items-center gap-1.5">
              <SourceBadge source="IMAGE_MODEL" />
              <span className="text-[12.5px] font-medium text-fg">{personal3D.label}</span>
            </div>
            <p className="text-[12px] text-fg-muted">{personal3D.detail}</p>
            {personal3D.onOpen && (
              <button type="button" className="min-h-8 text-[12.5px] text-accent hover:underline" onClick={personal3D.onOpen}>
                Senin gerçek 3B organına dön (içine dalış)
              </button>
            )}
          </div>
        )}
        {personal?.hasData && more && (
          <div className="mt-2 space-y-1 rounded-xl border border-ink-600/60 p-2.5" data-testid="interior-stage-personal">
            <p className="text-[12px] font-medium text-fg-muted">Kişisel veri · olası ilişki (tanı değildir):</p>
            {personal.labs.length > 0 && (
              <ul className="space-y-1">
                {personal.labs.map((l) => (
                  <LabRow key={l.testKey} l={l} compact />
                ))}
              </ul>
            )}
            {personal.findings.map((f, i) => (
              <p key={i} className="flex flex-wrap items-center gap-1.5 text-[12px] text-fg">
                <SourceBadge source={f.source} />
                {f.text}
              </p>
            ))}
          </div>
        )}
        {personal?.hasData && !more && (
          <button type="button" className="min-h-8 text-[13px] text-accent" onClick={() => setMore(true)} data-testid="interior-stage-personal-toggle">
            Benim verim · {personal.labs.length + personal.findings.length} olası ilişki
          </button>
        )}
      </div>

      <div className="px-4 pb-3 pt-2.5 side:px-7 side:pb-6" role="group" aria-label="Bu seviyede">
        {main && (
          <button
            type="button"
            data-testid="level-action"
            data-action={main.id}
            data-main="true"
            disabled={busy}
            onClick={() => onAction(main)}
            className="flex min-h-[54px] w-full items-center gap-3 rounded-full py-1.5 pl-6 pr-2 text-left text-ink-950 transition enabled:hover:brightness-110 disabled:opacity-60"
            style={{ background: 'color-mix(in oklab, var(--kh-accent) 82%, white)', color: '#050b16' }}
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-semibold leading-tight">{main.label}</span>
              {main.sub && <span className="block truncate text-[12.5px] leading-tight opacity-80">{main.sub}</span>}
            </span>
            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: '#050b16', color: 'color-mix(in oklab, var(--kh-accent) 82%, white)' }}>
              <ChevronRightIcon size={18} className={main.id === 'wall' || main.id === 'deeper' ? 'rotate-90' : ''} />
            </span>
          </button>
        )}
        {rest.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {rest.map((a) => (
              <button
                key={`${a.id}-${a.label}`}
                type="button"
                data-testid="level-action"
                data-action={a.id}
                disabled={busy}
                onClick={() => (a.id === 'info' ? setMore((v) => !v) : onAction(a))}
                className="flex min-h-[44px] min-w-0 flex-1 basis-[30%] items-center justify-center rounded-full border border-ink-600 bg-ink-950/60 px-3 text-center text-[13px] leading-tight text-fg-muted transition enabled:hover:text-fg disabled:opacity-50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-fg">{a.label}</span>
                  {a.sub && <span className="block truncate text-[12px]">{a.sub}</span>}
                </span>
              </button>
            ))}
          </div>
        )}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 text-[12px] text-fg-muted">
          <span data-testid="interior-label">{view2 && !view2.schematic ? 'Eğitimsel · Gerçek 3B modelin kesiti' : <>{label} · {layerLabel(view.scene, view.level, view.micro)}</>}</span>
          {view2 && (
            <button type="button" className="min-h-[44px] text-accent underline-offset-4 hover:underline disabled:opacity-50" data-testid="section-toggle" aria-pressed={view2.schematic} disabled={busy} onClick={view2.onToggle}>
              {view2.schematic ? 'Gerçek kesite dön' : 'Şematik iç görünüm'}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
