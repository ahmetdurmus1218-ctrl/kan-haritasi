import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Matrix4, type PerspectiveCamera, Vector3 } from 'three';
import type { LabelBus, LiveAnchor } from './bus';
import { type Area, Scanner, anchorWorld } from './scan';

const V = new Vector3();
/** Kamera bu süre durunca taranır (ms); geç beliren (solarak açılan) parçalar için bir kez daha. */
const STILL = 240;
const AGAIN = 1100;

/**
 * Canvas içindeki yarı: kamera durunca görünür nesneleri tarar, sonra her karede seçilen etiketlerin
 * bağlantı noktalarını ekrana izdüşürür (dönen kamera ve hareketli nesneler).
 */
export function LabelAnchors({ bus, enabled, epoch, area, translate }: { bus: LabelBus; enabled: boolean; /** Değişince yeniden taranır. */ epoch: string; area: Area; translate: (key: string) => string | null }) {
  const invalidate = useThree((s) => s.invalidate);
  const scanner = useRef<Scanner | null>(null);
  const st = useRef({ last: new Matrix4(), proj: new Matrix4(), moved: 0, dirty: true, again: 0, asked: 0, timer: 0 });
  const live = useRef({ enabled, area, translate });
  live.current = { enabled, area, translate };

  useEffect(() => {
    const s = st.current;
    const sc = new Scanner();
    scanner.current = sc;
    bus.covered = (x, y, w, h) => sc.covered(x, y, w, h);
    return () => {
      window.clearTimeout(s.timer);
      scanner.current?.dispose();
      scanner.current = null;
      bus.covered = () => 0;
    };
  }, [bus]);
  useEffect(() => {
    bus.redraw = invalidate;
    bus.rescan = () => {
      // En çok 0,7 saniyede bir: hareketli sahnede sürekli taranmasın
      const now = performance.now();
      if (now - st.current.asked < 700) return;
      st.current.asked = now;
      st.current.dirty = true;
      invalidate();
    };
    return () => {
      bus.redraw = () => undefined;
      bus.rescan = () => undefined;
    };
  }, [bus, invalidate]);
  useEffect(() => void bus.anchors.clear(), [bus, epoch, enabled]);
  // Yalnız panelin boyu değiştiyse noktalar yerinde kalır, yeni alana göre yeniden seçilir
  useEffect(() => {
    st.current.dirty = true;
    st.current.moved = performance.now();
    st.current.again = 0;
    invalidate();
  }, [epoch, enabled, area.left, area.top, area.right, area.bottom, invalidate]);

  useFrame(({ gl, scene, camera, size }, dt) => {
    const s = st.current;
    if (!live.current.enabled) return;
    const now = performance.now();
    const wake = (ms: number) => {
      window.clearTimeout(s.timer);
      s.timer = window.setTimeout(invalidate, ms);
    };
    const cam = camera as PerspectiveCamera;
    let moving = false;
    for (let i = 0; i < 16; i++)
      if (Math.abs(cam.matrixWorld.elements[i]! - s.last.elements[i]!) > 4e-4 || Math.abs(cam.projectionMatrix.elements[i]! - s.proj.elements[i]!) > 1e-4) {
        moving = true;
        break;
      }
    if (moving) {
      s.last.copy(cam.matrixWorld);
      s.proj.copy(cam.projectionMatrix);
      s.moved = now;
      s.dirty = true;
    }
    if (s.dirty) {
      if (now - s.moved >= STILL) {
        s.dirty = false;
        const found = scanner.current?.scan(gl, scene, cam, size.width / Math.max(1, size.height), live.current.area, live.current.translate) ?? [];
        bus.anchors.clear();
        for (const a of found) bus.anchors.set(a.key, Object.assign(a, { sx: a.x * size.width, sy: a.y * size.height, on: true }) as LiveAnchor);
        bus.onScan?.([...bus.anchors.values()]);
        if (!s.again) {
          s.again = now;
          wake(AGAIN);
        }
      } else wake(STILL - (now - s.moved) + 10);
    } else if (s.again > 0 && now - s.again >= AGAIN - 20) {
      s.again = -1;
      s.dirty = true;
      invalidate();
    }

    const { area: ar } = live.current;
    for (const key of bus.shown) {
      const a = bus.anchors.get(key);
      if (!a) continue;
      const w = anchorWorld(a, V);
      if (!w) {
        a.on = false;
        bus.rescan();
        continue;
      }
      w.project(cam);
      const x = ((w.x + 1) / 2) * size.width;
      const y = ((1 - w.y) / 2) * size.height;
      // Akan hücre yolun başına ışınlandıysa ya da alan dışına çıktıysa başka bir örnek seçilir
      const jumped = !moving && a.object !== null && Math.hypot(x - a.sx, y - a.sy) > 70;
      a.sx = x;
      a.sy = y;
      a.on = w.z < 1 && x > ar.left * size.width - 6 && x < ar.right * size.width + 6 && y > ar.top * size.height - 6 && y < ar.bottom * size.height + 6;
      if ((jumped || !a.on) && !moving) {
        a.on = a.on && !jumped;
        bus.rescan();
      }
    }
    if (bus.onFrame?.(dt)) invalidate();
  });
  return null;
}
