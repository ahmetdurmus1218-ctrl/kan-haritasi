import { Color, DoubleSide, type InstancedMesh, Matrix4, type Material, type Mesh, NoBlending, type Object3D, type PerspectiveCamera, type Scene, ShaderMaterial, Vector3, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { MERGED_LAYER } from '../../anatomy/merge';

/**
 * Etiketlerin bağlandığı noktalar: sahne küçük bir ara belleğe "kimlik + derinlik" olarak çizilir; her nesnenin
 * ekranda GERÇEKTEN görünen en iç pikseli bulunur ve derinliğinden dünya noktasına çevrilir. Böylece etiket
 * çizgisi hiçbir zaman arkada kalan, kesilmiş ya da panelin altındaki bir yüzeye gitmez.
 */

/** Nesnenin anahtarı: sabit ya da örneğe/noktaya göre (ör. akyuvar türü). */
export type KeyFn = (instance: number | undefined, point: Vector3) => string | null;
export type LabelKey = string | KeyFn;

/** Tıklama işleyicisine nesne anahtarını iliştirir (sahneler `pick('anahtar')` ile zaten adlandırılmıştır). */
export function tagKey<T extends (...args: never[]) => unknown>(handler: T, key: LabelKey): T {
  (handler as unknown as { kh?: LabelKey }).kh = key;
  return handler;
}

interface R3fObject {
  __r3f?: { handlers?: { onClick?: { kh?: LabelKey } } };
}

/** Nesnenin (ya da onu saran grubun) etiket anahtarı. */
export function keyOf(o: Object3D): LabelKey | null {
  let n: Object3D | null = o;
  while (n) {
    const own = (n.userData as { kh?: LabelKey }).kh;
    if (own) return own;
    const h = (n as R3fObject).__r3f?.handlers?.onClick?.kh;
    if (h) return h;
    n = n.parent;
  }
  return null;
}

export interface Anchor {
  key: string;
  /** Ekrandaki görünür alanı (ara bellek pikseli). */
  area: number;
  /** Ekrandaki yeri (0–1; y aşağı). */
  x: number;
  y: number;
  world: Vector3;
  /** Hareketli nesneyi izlemek için: nesne, örnek ve nesneye göre yerel nokta. */
  object: Object3D | null;
  instance: number;
  local: Vector3;
}

interface Entry {
  key: LabelKey;
  object: Mesh | null;
  /** Yerinden oynamayan ağ, noktaya göre bölge anahtarı. */
  regions?: boolean;
}

/** Kimlik haritasında her pikselin kendi bölgesinin kenarına uzaklığı (iki geçişli). */
export function insideDistance(ids: ArrayLike<number>, w: number, h: number): Uint16Array {
  const d = new Uint16Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!ids[i]) continue;
      const l = x > 0 && ids[i - 1] === ids[i] ? d[i - 1]! : 0;
      const u = y > 0 && ids[i - w] === ids[i] ? d[i - w]! : 0;
      d[i] = Math.min(l, u) + 1;
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!ids[i]) continue;
      const r = x < w - 1 && ids[i + 1] === ids[i] ? d[i + 1]! : 0;
      const b = y < h - 1 && ids[i + w] === ids[i] ? d[i + w]! : 0;
      d[i] = Math.min(d[i]!, Math.min(r, b) + 1);
    }
  return d;
}

const VERT = /* glsl */ `
  #include <common>
  #include <morphtarget_pars_vertex>
  #include <clipping_planes_pars_vertex>
  void main() {
    #include <begin_vertex>
    #include <morphtarget_vertex>
    #include <project_vertex>
    #include <clipping_planes_vertex>
  }`;
const FRAG = /* glsl */ `
  precision highp float;
  #include <clipping_planes_pars_fragment>
  uniform float uId;
  void main() {
    #include <clipping_planes_fragment>
    vec3 p = fract(gl_FragCoord.z * vec3(1.0, 255.0, 65025.0));
    p.xy -= p.yz / 255.0;
    gl_FragColor = vec4(uId / 255.0, p);
  }`;

const WIDTH = 168;
const M = new Matrix4();
const INV = new Matrix4();
const P = new Vector3();
const Q = new Vector3();

/** Görünür alan (0–1; y aşağı): panel ve üst çubuğun dışında kalan kısım. */
export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export class Scanner {
  private readonly target = new WebGLRenderTarget(8, 8, { depthBuffer: true });
  private readonly pool: ShaderMaterial[] = [];
  private pixels = new Uint8Array(0);
  private readonly clear = new Color();
  /** Son taramada modelin kapladığı pikseller (toplam tablosu; y aşağı) — etiketler modeli az örtsün diye. */
  private sum = new Uint32Array(0);
  private sw = 0;
  private sh = 0;

  /** Ekran dikdörtgeninin (0–1) model tarafından kaplanan payı. */
  covered(x: number, y: number, w: number, h: number): number {
    const c = (v: number, m: number) => Math.max(0, Math.min(m, Math.round(v * m)));
    const x0 = c(x, this.sw), x1 = c(x + w, this.sw), y0 = c(y, this.sh), y1 = c(y + h, this.sh);
    const n = (x1 - x0) * (y1 - y0);
    if (!n) return 0;
    const at = (i: number, j: number) => this.sum[j * (this.sw + 1) + i]!;
    return (at(x1, y1) - at(x0, y1) - at(x1, y0) + at(x0, y0)) / n;
  }

  private tally(w: number, h: number) {
    this.sw = w;
    this.sh = h;
    this.sum = new Uint32Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) {
        if (this.pixels[((h - 1 - y) * w + x) * 4]) row++;
        this.sum[(y + 1) * (w + 1) + x + 1] = this.sum[y * (w + 1) + x + 1]! + row;
      }
    }
  }

  private material(id: number): ShaderMaterial {
    let m = this.pool[id];
    if (!m) {
      m = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uId: { value: id } }, clipping: true, side: DoubleSide, blending: NoBlending, transparent: false });
      this.pool[id] = m;
    }
    return m;
  }

  scan(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, aspect: number, area: Area, translate: (key: string) => string | null): Anchor[] {
    const w = WIDTH;
    const h = Math.max(16, Math.min(420, Math.round(WIDTH / Math.max(0.2, aspect))));
    this.target.setSize(w, h);
    if (this.pixels.length !== w * h * 4) this.pixels = new Uint8Array(w * h * 4);

    // Çizilecek ağlar: anahtarlı/anahtarsız, dolu/saydam
    const solid: { mesh: Mesh; id: number }[] = [];
    const glass: { mesh: Mesh; id: number }[] = [];
    const skip: Object3D[] = [];
    const entries: Entry[] = [{ key: '', object: null }];
    const shared = new Map<string, number>();
    scene.updateMatrixWorld();
    scene.traverseVisible((o) => {
      const mesh = o as Mesh;
      const drawable = mesh.isMesh || 'isPoints' in o || 'isLine' in o || 'isSprite' in o;
      if (!drawable) return;
      // Birleşik ağ yerine onun çizdiği tekil parçalar taranır (her birinin kendi adı var)
      if ((o.userData as { khProxy?: boolean }).khProxy) return void skip.push(o);
      const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as Material | undefined;
      if (!mesh.isMesh || !mat || !mat.visible) return void skip.push(o);
      const clear = mat.transparent && mat.opacity < 0.9 ? true : mat.transparent && 'isShaderMaterial' in mat;
      const raw = keyOf(o);
      let id = 0;
      if (raw && !(clear && mat.opacity < 0.12)) {
        if (typeof raw === 'string') {
          const key = translate(raw);
          if (key) {
            const still = (o.userData as { kh?: LabelKey }).kh === raw && (o.userData as { still?: boolean }).still;
            if (still) id = shared.get(key) ?? 0;
            if (!id && entries.length < 255) {
              id = entries.push({ key, object: still ? null : mesh }) - 1;
              if (still) shared.set(key, id);
            }
          }
        } else if (entries.length < 255) {
          const still = !!(o.userData as { still?: boolean }).still;
          id = entries.push({ key: (i, p) => {
            const k = raw(i, p);
            return k && translate(k);
          }, object: still ? null : mesh, regions: still }) - 1;
        }
      }
      if (!clear) solid.push({ mesh, id });
      else if (id) glass.push({ mesh, id });
      else skip.push(o);
    });
    if (entries.length < 2) return [];

    const found = new Map<string, Anchor & { depthScore: number }>();
    const passes = glass.length ? 2 : 1;
    const saved = new Map<Mesh, Mesh['material']>();
    const masks = skip.map((o) => o.layers.mask);
    const bg = scene.background;
    const prev = gl.getRenderTarget();
    const alpha = gl.getClearAlpha();
    gl.getClearColor(this.clear);
    const auto = gl.autoClear;
    const put = (list: { mesh: Mesh; id: number }[], asId: boolean) => {
      for (const { mesh, id } of list) {
        saved.set(mesh, mesh.material);
        const src = Array.isArray(mesh.material) ? mesh.material[0]! : mesh.material;
        const m = this.material(asId ? id : 0);
        m.clippingPlanes = src.clippingPlanes;
        mesh.material = m;
      }
    };
    const restore = () => {
      for (const [mesh, m] of saved) mesh.material = m;
      saved.clear();
    };
    const see = camera.layers.mask;
    try {
      camera.layers.enable(MERGED_LAYER);
      skip.forEach((o) => (o.layers.mask = 0));
      scene.background = null;
      gl.setClearColor(0, 0);
      gl.autoClear = true;
      for (let pass = 0; pass < passes; pass++) {
        const hiddenGlass = pass === 0 ? glass.map((g) => g.mesh.layers.mask) : null;
        if (hiddenGlass) glass.forEach((g) => (g.mesh.layers.mask = 0));
        put(solid, pass === 0);
        if (pass === 1) put(glass, true);
        gl.setRenderTarget(this.target);
        gl.render(scene, camera);
        gl.readRenderTargetPixels(this.target, 0, 0, w, h, this.pixels);
        restore();
        if (hiddenGlass) glass.forEach((g, i) => (g.mesh.layers.mask = hiddenGlass[i]!));
        if (pass === 0) this.tally(w, h);
        this.collect(entries, w, h, camera, area, found);
      }
    } finally {
      camera.layers.mask = see;
      restore();
      skip.forEach((o, i) => (o.layers.mask = masks[i]!));
      scene.background = bg;
      gl.setRenderTarget(prev);
      gl.setClearColor(this.clear, alpha);
      gl.autoClear = auto;
    }
    const out = [...found.values()];
    for (const a of out) this.attach(a);
    return out;
  }

  private collect(entries: Entry[], w: number, h: number, camera: PerspectiveCamera, area: Area, found: Map<string, Anchor & { depthScore: number }>) {
    const px = this.pixels;
    const ids = new Uint16Array(w * h);
    for (let i = 0; i < ids.length; i++) ids[i] = px[i * 4]!;
    const x0 = Math.ceil(area.left * w);
    const x1 = Math.floor(area.right * w);
    // Bellek satırları alttan başlar
    const y0 = Math.ceil((1 - area.bottom) * h);
    const y1 = Math.floor((1 - area.top) * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < x0 || x >= x1 || y < y0 || y >= y1) ids[y * w + x] = 0;
    const point = (i: number) => {
      const d = px[i * 4 + 1]! / 255 + px[i * 4 + 2]! / 255 / 255 + px[i * 4 + 3]! / 255 / 65025;
      return new Vector3((((i % w) + 0.5) / w) * 2 - 1, ((Math.floor(i / w) + 0.5) / h) * 2 - 1, d * 2 - 1).unproject(camera);
    };
    // Bölgelere ayrılan ağ: 2×2 piksellik karolar kendi bölge kimliğini alır (bağlantı noktası bölgenin ortasında olsun)
    if (entries.some((e) => e.regions)) {
      const own = new Map<string, number>();
      entries = [...entries];
      for (let y = 0; y < h; y += 2)
        for (let x = 0; x < w; x += 2) {
          const tile = [y * w + x, y * w + x + 1, (y + 1) * w + x, (y + 1) * w + x + 1].filter((i, n) => (n % 2 === 0 || x + 1 < w) && i < ids.length && entries[ids[i]!]?.regions);
          if (!tile.length) continue;
          const key = (entries[ids[tile[0]!]!]!.key as KeyFn)(undefined, point(tile[0]!));
          let id = key ? own.get(key) : 0;
          if (key && id === undefined) own.set(key, (id = entries.push({ key, object: null }) - 1));
          for (const i of tile) ids[i] = id!;
        }
    }
    const dist = insideDistance(ids, w, h);
    const add = (key: string, i: number, object: Mesh | null, instance: number, area1: number) => {
      const cur = found.get(key);
      const s = dist[i]!;
      if (cur) cur.area += area1;
      if (cur && cur.depthScore >= s) return;
      const a = cur ?? { key, area: area1, x: 0, y: 0, world: new Vector3(), object: null, instance: -1, local: new Vector3(), depthScore: 0 };
      a.x = ((i % w) + 0.5) / w;
      a.y = 1 - (Math.floor(i / w) + 0.5) / h;
      a.world = point(i);
      a.object = object;
      a.instance = instance;
      a.depthScore = s;
      found.set(key, a);
    };
    // Sabit anahtar: kimlik başına en iç piksel
    const best = new Int32Array(entries.length).fill(-1);
    const count = new Int32Array(entries.length);
    const sx = new Float64Array(entries.length);
    const sy = new Float64Array(entries.length);
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i]!;
      if (!id || id >= entries.length) continue;
      count[id]!++;
      sx[id]! += i % w;
      sy[id]! += Math.floor(i / w);
    }
    const from = (id: number, i: number) => ((i % w) - sx[id]! / count[id]!) ** 2 + (Math.floor(i / w) - sy[id]! / count[id]!) ** 2;
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i]!;
      if (!id || id >= entries.length) continue;
      const e = entries[id]!;
      if (typeof e.key === 'function') {
        // Örneğe/noktaya göre anahtar: her ikinci piksel çözülür
        if ((i % w) % 2 || Math.floor(i / w) % 2) continue;
        const p = point(i);
        const inst = this.nearest(e.object!, p);
        const key = e.key(inst < 0 ? undefined : inst, p);
        if (key) add(key, i, e.object, inst, 4);
        continue;
      }
      const b = best[id]!;
      if (b < 0 || dist[i]! > dist[b]! || (dist[i] === dist[b] && from(id, i) < from(id, b))) best[id] = i;
    }
    for (let id = 1; id < entries.length; id++) if (best[id]! >= 0) add(entries[id]!.key as string, best[id]!, entries[id]!.object, -1, count[id]!);
  }

  /** Noktaya en yakın örnek (InstancedMesh). */
  private nearest(object: Object3D, p: Vector3): number {
    const im = object as InstancedMesh;
    if (!im.isInstancedMesh) return -1;
    let best = -1;
    let bd = Infinity;
    Q.copy(p);
    INV.copy(im.matrixWorld).invert();
    Q.applyMatrix4(INV);
    for (let i = 0; i < im.count; i++) {
      im.getMatrixAt(i, M);
      const e = M.elements;
      if (e[0] === 0 && e[5] === 0 && e[10] === 0) continue;
      const d = (e[12] - Q.x) ** 2 + (e[13] - Q.y) ** 2 + (e[14] - Q.z) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  }

  private attach(a: Anchor) {
    if (!a.object) return;
    if (a.instance < 0) a.instance = this.nearest(a.object, a.world);
    if (!instanceWorld(a, M)) return void (a.object = null);
    // Ölçeği sıfıra yakın örnek (gizli) izlenmez
    if (Math.abs(M.determinant()) < 1e-18) return void (a.object = null);
    a.local.copy(a.world).applyMatrix4(INV.copy(M).invert());
  }

  dispose() {
    this.target.dispose();
    this.pool.forEach((m) => m?.dispose());
  }
}

function instanceWorld(a: Anchor, out: Matrix4): boolean {
  const o = a.object!;
  const im = o as InstancedMesh;
  if (im.isInstancedMesh) {
    if (a.instance < 0 || a.instance >= im.count) return false;
    im.getMatrixAt(a.instance, out);
    out.premultiply(o.matrixWorld);
  } else out.copy(o.matrixWorld);
  return true;
}

/** Bağlantı noktasının bu karedeki dünya konumu; nesne kaybolduysa null. */
export function anchorWorld(a: Anchor, out: Vector3): Vector3 | null {
  if (!a.object) return out.copy(a.world);
  if (!instanceWorld(a, M)) return null;
  const e = M.elements;
  if (e[0] === 0 && e[1] === 0 && e[2] === 0) return null;
  P.copy(a.local).applyMatrix4(M);
  return Number.isFinite(P.x) ? out.copy(P) : null;
}
