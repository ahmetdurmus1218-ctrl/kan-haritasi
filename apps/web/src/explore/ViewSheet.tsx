import type { ReactNode } from 'react';
import { systemById } from '@kh/catalog';
import { Sheet } from '../components/Sheet';
import { DetachIcon, EyeIcon, EyeOffIcon, LayersIcon, MaximizeIcon, ScissorsIcon, TargetIcon } from '../components/icons';
import type { BodyModel } from '../anatomy/models';
import { MENU_SYSTEMS } from './systems';
import { type Layers, LayersFields } from './ui';

function Row({ icon, label, on, onClick }: { icon: ReactNode; label: string; on?: boolean; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} aria-pressed={on} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left text-[15px] text-fg hover:bg-ink-800">
        <span className={on ? 'text-accent' : 'text-fg-muted'}>{icon}</span>
        <span className="flex-1">{label}</span>
        {on !== undefined && (
          <span aria-hidden="true" className={`flex h-6 w-10 items-center rounded-full p-0.5 transition ${on ? 'justify-end bg-accent' : 'justify-start bg-ink-600'}`}>
            <span className="h-5 w-5 rounded-full bg-white" />
          </span>
        )}
      </button>
    </li>
  );
}

const Title = ({ children }: { children: ReactNode }) => <h3 className="mb-1.5 text-[13px] font-semibold text-fg-faint">{children}</h3>;

/** Telefonda 3B vücudun bütün görünüm seçenekleri tek yerde, adları yazılı (sahnenin üstünde simge kalabalığı olmasın). */
export function ViewSheet({
  open,
  onClose,
  body,
  onBody,
  system,
  onSystem,
  organ,
  tools,
  clip,
  onClip,
  related,
  onModelOnly,
  layers,
  onLayers,
  packs,
}: {
  open: boolean;
  onClose: () => void;
  body: BodyModel;
  onBody: (b: BodyModel) => void;
  system: string | null;
  onSystem: (id: string | null) => void;
  /** Seçili organın adı. */
  organ: string | null;
  tools: { isolate: boolean; onIsolate: () => void; detached: boolean; onDetach: () => void; onHide: () => void; inner: boolean | null; onInner: () => void; hidden: number; onRestore: () => void };
  clip: boolean;
  onClip: () => void;
  /** Sonuçla ilişkili organları belirginleştirme (sonuç yoksa null). */
  related: { on: boolean; toggle: () => void } | null;
  onModelOnly: () => void;
  layers: Layers;
  onLayers: (l: Layers) => void;
  packs: { active: number; onOpen: () => void };
}) {
  const done = (fn: () => void) => () => {
    fn();
    onClose();
  };
  const chip = (on: boolean) => `flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-[14px] ${on ? 'border-accent/70 bg-accent/10 text-fg' : 'border-ink-600 text-fg-muted'}`;
  return (
    <Sheet open={open} onClose={onClose} title="Görünüm">
      <div className="space-y-5 pb-2" data-testid="view-sheet">
        <section>
          <Title>Vücut</Title>
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-ink-800 p-1" role="radiogroup" aria-label="Vücut modeli">
            {(
              [
                ['male', 'Erkek'],
                ['female', 'Kadın'],
              ] as const
            ).map(([b, label]) => (
              <button key={b} type="button" role="radio" aria-checked={body === b} onClick={done(() => onBody(b))} className={`min-h-11 rounded-xl text-[15px] ${body === b ? 'bg-ink-600 text-fg' : 'text-fg-muted'}`}>
                {label}
              </button>
            ))}
          </div>
        </section>
        {organ && (
          <section>
            <Title>{organ}</Title>
            <ul className="-mx-2">
              <Row icon={<TargetIcon size={19} />} label="Yalnız bu organı göster" on={tools.isolate} onClick={done(tools.onIsolate)} />
              <Row icon={<DetachIcon size={19} />} label="Vücuttan ayır" on={tools.detached} onClick={done(tools.onDetach)} />
              {tools.inner !== null && <Row icon={<LayersIcon size={19} />} label="İç bölümlerini göster" on={tools.inner} onClick={done(tools.onInner)} />}
              <Row icon={<EyeOffIcon size={19} />} label="Bu organı gizle" onClick={done(tools.onHide)} />
            </ul>
          </section>
        )}
        <section>
          <Title>Tek sistem göster</Title>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Vücut sistemleri">
            <button type="button" className={chip(!system)} aria-pressed={!system} onClick={done(() => onSystem(null))}>
              Hepsi
            </button>
            {MENU_SYSTEMS.map((id) => {
              const s = systemById.get(id)!;
              return (
                <button key={id} type="button" className={chip(system === id)} aria-pressed={system === id} onClick={done(() => onSystem(id))}>
                  <span className="h-2 w-2 rounded-full" style={{ background: s.color }} aria-hidden="true" />
                  {s.nameTr}
                </button>
              );
            })}
          </div>
        </section>
        <section>
          <Title>Araçlar</Title>
          <ul className="-mx-2">
            <Row icon={<ScissorsIcon size={19} />} label="Keserek içini göster" on={clip} onClick={done(onClip)} />
            {related && <Row icon={<TargetIcon size={19} />} label="Sonucumla ilişkili organları belirginleştir" on={related.on} onClick={done(related.toggle)} />}
            {tools.hidden > 0 && <Row icon={<EyeIcon size={19} />} label={`Gizlenenleri geri getir (${tools.hidden})`} onClick={done(tools.onRestore)} />}
            <Row icon={<MaximizeIcon size={19} />} label="Yalnızca modeli göster" onClick={done(onModelOnly)} />
          </ul>
        </section>
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-[15px] text-accent">Katmanlar ve renkler</summary>
          <LayersFields layers={layers} onChange={onLayers} packs={packs} />
        </details>
      </div>
    </Sheet>
  );
}
