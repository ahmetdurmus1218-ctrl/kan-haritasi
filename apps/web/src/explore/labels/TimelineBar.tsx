import { useCallback, useEffect, useRef, useState } from 'react';
import { PauseIcon, PlayIcon } from '../../components/icons';
import type { SimScrub } from '../inside/kit';
import { STEP_SECONDS, TWITCH_SECONDS, type Timeline, fromBar, segmentAt, toBar } from './timeline';

/**
 * Zaman çubuğu. Oynarken süreç ağır çekim ilerler; parmakla kaydırınca sahne o ana gider ve durur.
 * onSegment: başlık ve (süreç türünde) sahnenin aşaması bölümle birlikte değişir.
 */
export function TimelineBar({ tl, scene, start, scrub, autoplay, onSegment, onPlaying }: { tl: Timeline; scene: string; start: number; scrub: { current: SimScrub }; autoplay: boolean; onSegment: (i: number, touched: boolean) => void; onPlaying: (p: boolean) => void }) {
  const [playing, setPlaying] = useState(autoplay);
  const pos = useRef(start);
  const turn = useRef(0);
  const seg = useRef(-1);
  const touched = useRef(false);
  const fills = useRef<(HTMLSpanElement | null)[]>([]);
  const knob = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState(() => segmentAt(tl, start));
  const cb = useRef({ onSegment, onPlaying });
  cb.current = { onSegment, onPlaying };

  const show = useCallback(() => {
    const bar = toBar(tl, pos.current);
    const n = tl.segments.length;
    fills.current.forEach((el, i) => el && (el.style.width = `${Math.min(1, Math.max(0, bar * n - i)) * 100}%`));
    if (knob.current) knob.current.style.left = `${bar * 100}%`;
    if (input.current) input.current.value = String(Math.round(bar * 1000));
    const i = segmentAt(tl, pos.current);
    if (i !== seg.current) {
      seg.current = i;
      setActive(i);
      if (input.current) input.current.setAttribute('aria-valuetext', tl.segments[i]!.title);
      cb.current.onSegment(i, touched.current);
    }
    const s = scrub.current;
    if (tl.kind === 'beat') {
      if (scene === 'sarkomer') s.time = (turn.current + pos.current) * TWITCH_SECONDS;
      else s.beat = turn.current + pos.current;
    } else if (touched.current) s.time = pos.current * tl.segments.length * STEP_SECONDS;
    s.redraw();
  }, [tl, scene, scrub]);

  useEffect(() => {
    const s = scrub.current;
    show();
    return () => {
      s.time = null;
      s.beat = null;
    };
  }, [show, scrub]);
  useEffect(() => cb.current.onPlaying(playing), [playing]);
  useEffect(() => {
    if (!playing) return;
    // Süreç türünde, dokunulana kadar sahne kendi hızında yaşar; çubuk yalnız yeri gösterir.
    if (tl.kind === 'steps' && !touched.current) return;
    let id = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      let p = pos.current + dt / tl.duration;
      if (p >= 1) {
        if (tl.kind === 'beat') {
          turn.current += 1;
          p -= 1;
        } else {
          pos.current = 0.99999;
          show();
          setPlaying(false);
          return;
        }
      }
      pos.current = p;
      show();
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [playing, tl, show]);

  const seek = (bar: number) => {
    touched.current = true;
    pos.current = fromBar(tl, bar);
    setPlaying(false);
    seg.current = -1;
    show();
  };
  const idle = tl.kind === 'steps' && !touched.current;

  return (
    <div className="mt-2.5" data-testid="timeline" data-kind={tl.kind} data-segment={active} data-playing={playing && !idle ? 'true' : 'false'}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink-600 text-fg hover:border-ink-500"
          aria-label={playing && !idle ? 'Durdur' : 'Oynat'}
          data-testid="timeline-play"
          onClick={() => {
            if (idle || !playing) {
              touched.current = true;
              if (tl.kind === 'steps' && pos.current >= 0.999) pos.current = 0;
              seg.current = -1;
              show();
              setPlaying(false);
              requestAnimationFrame(() => setPlaying(true));
            } else setPlaying(false);
          }}
        >
          {playing && !idle ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
        </button>
        <div className="relative h-11 min-w-0 flex-1">
          <div className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 gap-1.5" aria-hidden="true">
            {tl.segments.map((s, i) => (
              <span key={s.title} className="h-[6px] flex-1 overflow-hidden rounded-full bg-ink-600">
                <span ref={(el) => void (fills.current[i] = el)} className="block h-full bg-[var(--kh-accent)]" />
              </span>
            ))}
          </div>
          <span ref={knob} aria-hidden="true" className="absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[var(--kh-accent)] bg-white shadow" />
          <input
            ref={input}
            type="range"
            min={0}
            max={1000}
            defaultValue={0}
            aria-label="Zaman çubuğu"
            data-testid="timeline-range"
            className="absolute inset-0 h-full w-full cursor-pointer touch-none opacity-0"
            onChange={(e) => seek(Number(e.target.value) / 1000)}
          />
        </div>
      </div>
      {tl.segments.length <= 4 && (
        <div className="ml-[3.25rem] flex gap-1.5" aria-hidden="true">
          {tl.segments.map((s, i) => (
            <span key={s.title} className={`line-clamp-2 min-w-0 flex-1 text-[12px] leading-tight ${i === active ? 'font-semibold text-fg' : 'text-fg-muted'}`}>{s.label}</span>
          ))}
        </div>
      )}
      <p className="mt-1 text-[12px] text-fg-muted">{tl.hint}{tl.kind === 'beat' ? ' Ağır çekim.' : ''}</p>
    </div>
  );
}
