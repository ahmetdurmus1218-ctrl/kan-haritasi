import { structureById } from '@kh/catalog';
import type { BodyModel } from '../anatomy/assets.generated';
import { useSetting } from '../state/settings';
import { useSex } from './homeData';

/** Yapı tek bir cinsiyette bulunuyorsa o vücut; değilse kullanıcının seçimi (Otomatik: profildeki cinsiyet). */
export function bodyFor(structure: string | undefined, pref: 'auto' | BodyModel, sex: string): BodyModel {
  const own = structure ? structureById.get(structure)?.sex : undefined;
  return own ?? (pref === 'auto' ? (sex === 'female' ? 'female' : 'male') : pref);
}

export function useBody(structure?: string): BodyModel {
  const [pref] = useSetting('bodyModel');
  return bodyFor(structure, pref, useSex());
}
