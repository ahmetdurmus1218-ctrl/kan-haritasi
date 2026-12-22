import { Box3, BufferGeometry, Float32BufferAttribute, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { ModelPart } from '../anatomy/models';
import { bodyFor } from '../lib/bodyChoice';
import { centerline, flowAssets, isFlowOrgan, mechanisms } from '../explore/OrganFlow';
import { tours } from '../explore/organTours';

describe('Normal işleyiş', () => {
  it('kalp dışındaki her hareketli organın gerçek model tanımı var', () => {
    for (const id of new Set([...Object.keys(tours), ...Object.keys(mechanisms)])) {
      if (id === 'heart') continue;
      expect(isFlowOrgan(id), id).toBe(true);
      if (isFlowOrgan(id) && id !== 'ear') expect(flowAssets(id).length, id).toBeGreaterThan(0);
    }
  });
  it('boru biçimli parçanın orta çizgisi kendi ekseninde ilerler', () => {
    const pos: number[] = [];
    for (let y = 0; y <= 20; y++) for (let k = 0; k < 8; k++) pos.push(0.1 + Math.cos((k * Math.PI) / 4) * 0.01, y / 20, Math.sin((k * Math.PI) / 4) * 0.01);
    const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pos, 3));
    const box = new Box3(new Vector3(0.09, 0, -0.01), new Vector3(0.11, 1, 0.01));
    const line = centerline({ geometry, box, matrix: new Matrix4() } as ModelPart, 'y', 5);
    expect(line).toHaveLength(5);
    line.forEach((p, i) => {
      expect(p.x).toBeCloseTo(0.1, 3);
      if (i) expect(p.y).toBeGreaterThan(line[i - 1]!.y);
    });
  });
});

it('cinsiyete özgü yapı kendi vücudunda açılır, diğerlerinde seçim geçerlidir', () => {
  expect(bodyFor('uterus', 'auto', 'unspecified')).toBe('female');
  expect(bodyFor('prostate', 'female', 'female')).toBe('male');
  expect(bodyFor('liver', 'auto', 'female')).toBe('female');
  expect(bodyFor('liver', 'male', 'female')).toBe('male');
  expect(bodyFor(undefined, 'auto', 'unspecified')).toBe('male');
});
