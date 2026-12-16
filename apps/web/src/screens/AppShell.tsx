import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { MENU_SYSTEMS } from '../explore/systems';
import { systemById } from '@kh/catalog';
import { useVault } from '../state/VaultContext';
import { useImmersive } from '../state/immersive';
import { type Route, go } from '../state/router';
import { useHealthModel } from '../lib/analysisBridge';
import { bodySummary, organName } from '../lib/summary';
import { TONE } from '../lib/tone';
import { ThemeToggle } from '../components/ThemeToggle';
import { Sheet } from '../components/Sheet';
import { SearchSheet } from '../components/SearchSheet';
import { BrandLogo } from '../components/BrandLogo';
import {
  BodyIcon,
  BrainIcon,
  ChartIcon,
  ChevronRightIcon,
  FlaskIcon,
  FolderIcon,
  GearIcon,
  HeartPulseIcon,
  HomeIcon,
  ListIcon,
  MicroscopeIcon,
  PulseIcon,
  ScanIcon,
  SparkIcon,
  FileTextIcon,
} from '../components/icons';

type NavKey = 'home' | 'mybody' | 'anatomylab' | 'simlab' | 'results' | 'images' | 'timeline' | 'documents' | 'settings' | 'explore' | 'brain';
type GroupKey = 'home' | 'lab' | 'analyses' | 'reports' | 'journey' | 'settings';
type IconC = (p: { size?: number }) => ReactNode;

interface NavItem {
  key: NavKey;
  label: string;
  icon: IconC;
  route: Route;
}

const ITEMS: Record<NavKey, NavItem> = {
  home: { key: 'home', label: 'Ana Ekran', icon: HomeIcon, route: { name: 'home' } },
  anatomylab: { key: 'anatomylab', label: 'Anatomi Laboratuvarı', icon: MicroscopeIcon, route: { name: 'anatomylab' } },
  simlab: { key: 'simlab', label: 'Simülasyon', icon: PulseIcon, route: { name: 'simlab' } },
  results: { key: 'results', label: 'Sonuçlarım', icon: ListIcon, route: { name: 'results' } },
  mybody: { key: 'mybody', label: 'Vücudum', icon: BodyIcon, route: { name: 'mybody' } },
  timeline: { key: 'timeline', label: 'Zaman Çizelgem', icon: ChartIcon, route: { name: 'timeline' } },
  documents: { key: 'documents', label: 'Belgelerim', icon: FolderIcon, route: { name: 'documents' } },
  images: { key: 'images', label: 'Görüntülerim', icon: ScanIcon, route: { name: 'images' } },
  explore: { key: 'explore', label: '3B Vücut', icon: BodyIcon, route: { name: 'body' } },
  brain: { key: 'brain', label: 'Beyin haritası', icon: BrainIcon, route: { name: 'brain' } },
  settings: { key: 'settings', label: 'Ayarlar ve Gizlilik', icon: GearIcon, route: { name: 'privacy' } },
};

interface Group {
  key: GroupKey;
  label: string;
  icon: IconC;
  items: NavKey[];
}

export const GROUPS: Group[] = [
  { key: 'home', label: 'Ana Ekran', icon: HomeIcon, items: ['home'] },
  { key: 'lab', label: 'Laboratuvar', icon: FlaskIcon, items: ['anatomylab', 'simlab'] },
  { key: 'analyses', label: 'Analizler', icon: SparkIcon, items: ['results', 'mybody', 'timeline'] },
  { key: 'reports', label: 'Raporlar', icon: FileTextIcon, items: ['documents', 'images'] },
  { key: 'journey', label: 'Serüven', icon: HeartPulseIcon, items: ['explore', 'brain'] },
  { key: 'settings', label: 'Ayarlar', icon: GearIcon, items: ['settings'] },
];

export function activeKey(route: Route): NavKey | 'add' {
  switch (route.name) {
    case 'home':
      return 'home';
    case 'add':
      return 'add';
    case 'mybody':
    case 'organ':
    case 'system':
    case 'personalOrgan':
      return 'mybody';
    case 'brain':
      return 'brain';
    case 'atlas':
    case 'body':
    case 'simulation':
    case 'interior':
      return 'explore';
    case 'anatomylab':
    case 'coverage':
      return 'anatomylab';
    case 'simlab':
    case 'flow':
    case 'physiology':
      return 'simlab';
    case 'timeline':
      return 'timeline';
    case 'documents':
    case 'document':
      return 'documents';
    case 'results':
    case 'result':
      return 'results';
    case 'images':
    case 'sentence':
      return 'images';
    case 'privacy':
    case 'about':
      return 'settings';
  }
}

/** Etkin alt sayfanın bölümü ("Dosya Yükle" Raporlar bölümündedir). */
export function groupOf(key: NavKey | 'add'): GroupKey {
  if (key === 'add') return 'reports';
  return GROUPS.find((g) => g.items.includes(key))!.key;
}



/** Bildirimler: yalnızca gerçek verinden (kritik sonuçlar, dikkat isteyen organlar). Açılınca hesaplanır. */
function Notices({ onGo }: { onGo: (r: Route) => void }) {
  const { model } = useHealthModel();
  const summary = useMemo(() => (model ? bodySummary(model) : null), [model]);
  if (!summary) return <p className="text-sm text-fg-muted">Hazırlanıyor…</p>;
  const items = [
    ...summary.urgent.map((u) => ({ title: u.label, detail: `${u.detail ?? ''} · acil değerlendirme gerektirebilir`, route: u.route, tone: 'urgent' as const })),
    ...summary.organs.map((o) => ({ title: organName(o.organ), detail: o.reasons.slice(0, 3).join(' · '), route: { name: 'organ', id: o.organ, view: 'benim' } as Route, tone: o.tone })),
  ];
  if (!items.length) return <p className="text-sm text-fg-muted">Bildirim yok. Dikkat isteyen bir sonuç olursa burada görünür.</p>;
  return (
    <ul className="-mx-2 space-y-0.5" data-testid="notices">
      {items.slice(0, 12).map((it) => (
        <li key={it.title + it.detail}>
          <button type="button" className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-ink-800" onClick={() => onGo(it.route)}>
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${TONE[it.tone].dot}`} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium text-fg">{it.title}</span>
              <span className="block truncate text-xs text-fg-faint">{it.detail}</span>
            </span>
            <ChevronRightIcon size={16} />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  const { lock, hidden } = useVault();
  const active = activeKey(route);

  // Keşfet'te telefonun üst çubuğu gizlenir (3B sahne kendi gezinme yolunu gösterir); "yalnızca model"
  // kipinde ise tüm çerçeve gizlenir.
  const immersive = useImmersive();
  const explore = route.name === 'body' || route.name === 'simulation';
  const [searching, setSearching] = useState(false);
  const [sheet, setSheet] = useState<null | 'systems' | 'notices' | 'more'>(null);

  // Ctrl/⌘+K: genel arama (3B ekranın kendi araması varken çakışmasın diye orada devre dışı).
  useEffect(() => {
    if (explore) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLocaleLowerCase('en') === 'k') {
        e.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [explore]);

  const sheetGo = (r: Route) => {
    setSheet(null);
    go(r);
  };

  const home = route.name === 'home';
  const title = route.name === 'atlas' ? 'Vücudu keşfet' : active === 'add' ? 'Tahlil yükle' : ITEMS[active].label;
  function back() {
    if (history.length <= 1) go({ name:'home' });
    else history.back();
  }
  useEffect(() => {
    document.querySelector('main')?.scrollTo(0,0);
  },[route.name]);
  return (<div className="flex h-full min-h-0 flex-col">
    {!immersive && <header className="flex shrink-0 items-center justify-between gap-2 border-b border-ink-700 px-4 py-2">
      {home ? <div className="flex items-center gap-2 font-semibold"><BrandLogo size={30}/>Kan Haritası</div> :
        <><button className="min-h-11 min-w-14 text-sm text-accent" onClick={back}>‹ Geri</button>
        <span className="truncate text-sm font-semibold">{title}</span></>}
      <button className="min-h-11 shrink-0 rounded-xl px-2 text-sm text-fg-muted" onClick={()=>setSheet('more')}>Daha fazla</button>
    </header>}
    <main className={`min-h-0 flex-1 overflow-y-auto safe-bottom ${hidden ? 'privacy-veil' : ''}`}>{children}</main>
    <Sheet open={sheet==='more'} onClose={()=>setSheet(null)} title="Daha fazla">
      <div className="grid gap-1">
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost min-h-11" onClick={()=>{setSheet(null);setSearching(true)}}>Ara</button>
          <button className="btn-ghost min-h-11" onClick={()=>setSheet('notices')}>Bildirimler</button>
          <ThemeToggle className="icon-btn h-11 w-11" />
          <button className="btn-ghost min-h-11" onClick={lock}>Kilitle</button>
        </div>
        {Object.values(ITEMS).map(item=><button key={item.key} className="flex min-h-12 items-center gap-3 border-b border-ink-700 text-left" onClick={()=>sheetGo(item.route)}><item.icon size={18}/>{item.label}</button>)}
        <button className="min-h-12 text-left" onClick={()=>setSheet('systems')}>Sistemler</button>
      </div>
    </Sheet>
      <Sheet open={sheet === 'systems'} onClose={() => setSheet(null)} title="Sistemler">
        <p className="-mt-1 mb-3 text-xs text-fg-faint">Bir sistemi 3B vücutta aç: organları ve yapıları vurgulanır.</p>
        <ul className="grid grid-cols-2 gap-2" data-testid="systems-sheet">
          {MENU_SYSTEMS.map((id) => {
            const s = systemById.get(id)!;
            return (
              <li key={id}>
                <button type="button" className="kh-tile w-full" onClick={() => sheetGo({ name: 'body', system: id })} style={{ ['--kh-accent' as string]: s.color }}>
                  <span className="kh-tile-dot" aria-hidden="true" />
                  {s.nameTr}
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="btn-ghost mt-4 w-full" onClick={() => sheetGo({ name: 'anatomylab' })}>
          <MicroscopeIcon size={16} /> Anatomi Laboratuvarı
        </button>
      </Sheet>
      <Sheet open={sheet === 'notices'} onClose={() => setSheet(null)} title="Bildirimler">
        {sheet === 'notices' && <Notices onGo={sheetGo} />}
      </Sheet>
      <SearchSheet open={searching} onClose={() => setSearching(false)} />
    </div>
  );
}
