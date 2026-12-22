import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Box3, CatmullRomCurve3, type InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import type { ModelPart } from '../../anatomy/models';
import type { BodyModel } from '../../anatomy/assets.generated';
import { type Route, bodyRoutes, centerline } from '../OrganFlow';

/**
 * Bir noktaya dokununca o yoldan geçen akış: gerçek modelin üstünde, vücut koordinatlarında. Yönler ve sıra
 * anatomiye uygundur; hız, tane sayısı ve kalınlık gösterim içindir (ölçüm değildir).
 */
const BLOOD = '#ff9c74';
const BLUE = '#78bfdb';
const RIGHT = new Set(['right-atrium', 'right-ventricle', 'tricuspid', 'pulmonary-valve']);
const LEFT = new Set(['left-atrium', 'left-ventricle', 'mitral', 'aortic-valve']);

const VESSELS = new Set(['aorta', 'pulmonary-vessels', 'carotid-arteries', 'renal-vessels', 'abdominal-vessels', 'veins', 'limb-vessels', 'coronary-arteries', 'eye-vessels']);
const TUBES = new Set([...VESSELS, 'airways', 'urinary-tract', 'esophagus', 'fallopian-tubes', 'male-genitals']);

function heartRoutes(parts: ModelPart[], label: string | null): Route[] {
  const mid = (structure: string, test: (l: string) => boolean) => {
    const b = new Box3();
    for (const p of parts) if (p.structure === structure && p.label && test(p.label)) b.union(p.box);
    return b.isEmpty() ? null : b.getCenter(new Vector3());
  };
  const side = (left: boolean): Route | null => {
    const h = (l: string) => mid('heart', (x) => x === l);
    const top = h(left ? 'left-atrium' : 'right-atrium');
    const inlet = h(left ? 'mitral' : 'tricuspid');
    const vent = h(left ? 'left-ventricle' : 'right-ventricle');
    const outlet = h(left ? 'aortic-valve' : 'pulmonary-valve');
    if (!top || !inlet || !vent || !outlet) return null;
    const bottom = vent.clone().add(new Vector3(0, -0.017, 0));
    const lift = outlet.clone().add(new Vector3(0, 0.02, 0));
    const out = left ? mid('aorta', (l) => /ascending|arch/i.test(l)) : mid('pulmonary-vessels', (l) => /trunk/i.test(l));
    const from = left ? null : mid('veins', (l) => /superior vena cava/i.test(l));
    const points = [...(from ? [from.lerp(top, 0.55)] : []), top, inlet, bottom, vent.clone().lerp(outlet, 0.5), outlet, lift];
    if (out && out.y > lift.y + 0.006) points.push(out);
    return { points, width: 0.0019, tint: left ? BLOOD : BLUE, count: 14, speed: 0.2 };
  };
  const want = label && RIGHT.has(label) ? [false] : label && LEFT.has(label) ? [true] : [false, true];
  return want.map(side).filter((r): r is Route => !!r);
}

/** Boru biçimli tek parçanın orta çizgisi; dallanan ağlarda (çizgi boşluktan geçer) null. */
export function tubeLine(part: ModelPart): Vector3[] | null {
  const size = part.box.getSize(new Vector3());
  const axis = size.y >= size.x ? 'y' : 'x';
  const len = size[axis];
  if (len < 0.004 || size.z > len) return null;
  const n = 10;
  const line = centerline(part, axis, n);
  if (line.length < 4) return null;
  const pos = part.geometry.getAttribute('position');
  const v = new Vector3();
  let sum = 0;
  let count = 0;
  const step = Math.max(1, Math.floor(pos.count / 800));
  for (let i = 0; i < pos.count; i += step) {
    v.fromBufferAttribute(pos, i).applyMatrix4(part.matrix);
    const k = Math.min(line.length - 1, Math.max(0, Math.floor(((v[axis] - part.box.min[axis]) / len) * line.length)));
    const c = line[k]!;
    sum += Math.hypot(v.x - c.x, v.y - c.y, v.z - c.z);
    count++;
  }
  return sum / Math.max(1, count) < len * 0.13 ? line : null;
}

/** Dokunulan yapının akış yolları (yoksa boş: yalnız yapı aydınlanır). */
export function routesFor(structure: string, label: string | null, parts: ModelPart[], body: BodyModel): Route[] {
  if (structure === 'heart') return heartRoutes(parts, label);
  if (TUBES.has(structure) && label) {
    const mine = parts.filter((p) => p.structure === structure && p.label === label);
    const heart = new Box3();
    for (const p of parts) if (p.structure === 'heart') heart.union(p.box);
    const hc = heart.isEmpty() ? new Vector3(0.02, 0.48, 0.03) : heart.getCenter(new Vector3());
    const out: Route[] = [];
    for (const p of mine) {
      const line = tubeLine(p);
      if (!line) continue;
      const size = p.box.getSize(new Vector3());
      const thick = Math.min(size.x, size.y, size.z);
      const vein = /\b(vein|vena|sinus)\b/i.test(label) && !/pulmonary/i.test(label);
      const pulmonary = structure === 'pulmonary-vessels';
      const toHeart = vein || (pulmonary && /vein/i.test(label));
      // Atardamar kalpten uzağa, toplardamar kalbe; idrar ve lokma yukarıdan aşağı
      const near = line[0]!.distanceTo(hc) < line[line.length - 1]!.distanceTo(hc);
      const flip = VESSELS.has(structure) ? near === toHeart : line[0]!.y < line[line.length - 1]!.y;
      if (flip) line.reverse();
      const blue = vein || (pulmonary && !/vein/i.test(label));
      const tint = !VESSELS.has(structure) ? (structure === 'airways' ? '#a8ecf2' : '#ffe08a') : blue ? BLUE : BLOOD;
      out.push({ points: line, width: Math.max(0.0006, Math.min(0.0028, thick * 0.12)), tint, bare: true, count: 9, speed: 0.22 });
      if (out.length >= 4) break;
    }
    if (out.length) return out;
  }
  return bodyRoutes(structure, parts, body);
}

const Z = new Vector3(0, 0, 1);
const M = new Matrix4();
const P = new Vector3();
const Q = new Quaternion();
const S = new Vector3();

function Stream({ route, still }: { route: Route; still: boolean }) {
  const { curve, tube, dot, glow, line } = useMemo(() => {
    const curve = new CatmullRomCurve3(route.points);
    const w = Math.max(0.0005, route.width);
    return {
      curve,
      tube: new TubeGeometry(curve, 60, w * 0.55, 8, false),
      dot: new SphereGeometry(w * 0.72, 12, 8),
      glow: new MeshBasicMaterial({ color: route.tint, depthTest: false, transparent: true }),
      line: new MeshBasicMaterial({ color: route.tint, depthTest: false, transparent: true, opacity: 0.28 }),
    };
  }, [route]);
  useEffect(() => () => [tube, dot, glow, line].forEach((d) => d.dispose()), [tube, dot, glow, line]);
  const ref = useRef<InstancedMesh>(null);
  const n = Math.round(Math.max(6, (route.count ?? 6) + 2) * 1.6);
  useFrame(({ clock, invalidate }) => {
    const m = ref.current;
    if (!m) return;
    const t = still ? 0 : clock.getElapsedTime();
    for (let i = 0; i < n; i++) {
      const wave = (1 - Math.cos(t * 1.56)) * 0.5;
      const u = route.tidal ? (wave * 0.86 + (i / n) * 0.14) % 1 : (t * (route.speed ?? 0.25) + i / n) % 1;
      curve.getPointAt(u, P);
      Q.setFromUnitVectors(Z, curve.getTangentAt(u));
      const fade = Math.min(1, Math.min(u, 1 - u) * 14);
      M.compose(P, Q, S.set(fade, fade, 1.7 * fade));
      m.setMatrixAt(i, M);
    }
    m.instanceMatrix.needsUpdate = true;
    if (!still) invalidate();
  });
  return (
    <>
      <mesh geometry={tube} material={line} renderOrder={20} raycast={() => null} />
      <instancedMesh ref={ref} args={[dot, glow, n]} frustumCulled={false} renderOrder={21} raycast={() => null} />
    </>
  );
}

export function FlowRoutes({ routes, still }: { routes: Route[]; still: boolean }) {
  return (
    <group>
      {routes.map((r, i) => (
        <Stream key={i} route={r} still={still} />
      ))}
    </group>
  );
}
