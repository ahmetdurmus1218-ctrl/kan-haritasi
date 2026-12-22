import { useRef } from 'react';
import type { Anchor } from './scan';

/** Tuvaldeki tarayıcı ile üstündeki etiket katmanı arasındaki bağ (kare başına React çizimi olmadan). */
export interface LiveAnchor extends Anchor {
  /** Bu karedeki ekran yeri (piksel) ve görünürlüğü. */
  sx: number;
  sy: number;
  on: boolean;
}
export interface LabelBus {
  anchors: Map<string, LiveAnchor>;
  /** Ekranda etiketi olan anahtarlar (yalnız bunlar her karede izlenir). */
  shown: Set<string>;
  onScan: ((found: LiveAnchor[]) => void) | null;
  /** Ekran dikdörtgeninin (0–1) model tarafından kaplanan payı. */
  covered: (x: number, y: number, w: number, h: number) => number;
  /** Kutuları ve çizgileri yaz; hâlâ hareket varsa true. */
  onFrame: ((dt: number) => boolean) | null;
  /** Yeniden tara / yeniden çiz. */
  rescan: () => void;
  redraw: () => void;
}
export const useLabelBus = (): LabelBus => {
  const ref = useRef<LabelBus>(null);
  ref.current ??= { anchors: new Map(), shown: new Set(), onScan: null, onFrame: null, covered: () => 0, rescan: () => undefined, redraw: () => undefined };
  return ref.current;
};
