import { hrefFor } from '../state/router';

type Tab = 'results' | 'documents' | 'timeline';
const TABS: [Tab, string][] = [
  ['results', 'Sonuçlar'],
  ['documents', 'Belgeler'],
  ['timeline', 'Zaman'],
];

/** Telefonda Sonuçlar bölümünün üç görünümü (masaüstünde bunlar üst çubuktadır). */
export function DataTabs({ active }: { active: Tab }) {
  return (
    <nav aria-label="Sonuçlar ve belgeler" className="mb-5 grid grid-cols-3 rounded-full bg-ink-700/70 p-1 md:hidden">
      {TABS.map(([key, label]) => (
        <a
          key={key}
          href={hrefFor({ name: key })}
          aria-current={active === key ? 'page' : undefined}
          className={`flex min-h-[44px] items-center justify-center rounded-full px-2 text-sm font-medium transition ${active === key ? 'bg-ink-850 text-fg shadow-[var(--shadow-card)]' : 'text-fg-muted hover:text-fg'}`}
        >
          {label}
        </a>
      ))}
    </nav>
  );
}
