import { describe, expect, it } from 'vitest';
import { BoxGeometry, Box3, Matrix4, Vector3 } from 'three';
import { mergeGroups, mergeSteps } from '../anatomy/merge';
import type { ModelPart } from '../anatomy/models';

const part = (id: string, structure: string, matrix = new Matrix4()): ModelPart => ({ id, body: 'male', asset: 'skeleton', structure, label: null, element: null, source: null, adapted: false, geometry: new BoxGeometry(1, 1, 1), matrix, box: new Box3() });
const run = (parts: ModelPart[]) => {
  const it = mergeSteps(parts);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
};

describe('birleşik çizim', () => {
  it('yalnız aynı görünen parçalar kümelenir, tek kalan parça kümelenmez', () => {
    const g = mergeGroups([part('a', 'bones'), part('b', 'bones'), part('c', 'liver')], (p) => p.structure);
    expect(g.map((x) => x.parts.map((p) => p.id))).toEqual([['a', 'b']]);
  });
  it('parçalar dünya koordinatında, üçgen sayısı korunarak birleşir', () => {
    const g = run([part('a', 'bones'), part('b', 'bones', new Matrix4().makeTranslation(5, 0, 0).scale(new Vector3(2, 1, 1)))]);
    expect(g.index!.count).toBe(72);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.toArray()).toEqual([-0.5, -0.5, -0.5]);
    expect(g.boundingBox!.max.toArray()).toEqual([6, 0.5, 0.5]);
  });
  it('aynalanmış parçada yüzeyler dışarı bakar', () => {
    const g = run([part('a', 'bones', new Matrix4().makeScale(-1, 1, 1))]);
    const [p, n, ix] = [g.getAttribute('position'), g.getAttribute('normal'), g.index!];
    const v = (i: number) => new Vector3().fromBufferAttribute(p, ix.getX(i));
    for (let i = 0; i < ix.count; i += 3) {
      const face = v(i + 1).sub(v(i)).cross(v(i + 2).sub(v(i)));
      expect(face.dot(new Vector3().fromBufferAttribute(n, ix.getX(i)))).toBeGreaterThan(0);
    }
  });
});
