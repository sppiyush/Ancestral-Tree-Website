import { PartialDate, PersonDetails } from '../family/family';

export const LIFE_STAGES = ['INFANCY', 'CHILDHOOD', 'YOUTH', 'ADULTHOOD', 'LATER_LIFE'] as const;
export type LifeStage = (typeof LIFE_STAGES)[number];

export interface PhotoDetails {
  caption: string | null;
  taken: PartialDate;
  lifeStage: LifeStage | null;
  profile: boolean;
}

export interface Photo extends PhotoDetails {
  id: number;
  personId: number;
  version: number;
  width: number;
  height: number;
}

export type Moment = { kind: 'birth' | 'death'; date: PartialDate } | { kind: 'photo'; photo: Photo };

export function photoUrl(id: number, size: 'thumb' | 'full'): string {
  return `/api/photos/${id}/file?size=${size}`;
}

/** Year, month, day. A part that is not known sorts before any that is. */
function order(a: PartialDate, b: PartialDate): number {
  return a.year! - b.year! || (a.month ?? 0) - (b.month ?? 0) || (a.day ?? 0) - (b.day ?? 0);
}

/**
 * A life from birth to death. Photos in a year of death come before it unless they are known to
 * be later. Photos without a date are kept apart, because their place would be a guess.
 */
export function lifeInPhotos(photos: Photo[], details: PersonDetails): { moments: Moment[]; undated: Photo[] } {
  const dated = photos.filter((photo) => photo.taken.year !== null).sort((a, b) => order(a.taken, b.taken) || a.id - b.id);
  const stage = (photo: Photo) => (photo.lifeStage ? LIFE_STAGES.indexOf(photo.lifeStage) : LIFE_STAGES.length);
  const undated = photos.filter((photo) => photo.taken.year === null).sort((a, b) => stage(a) - stage(b) || a.id - b.id);
  const moments: Moment[] = dated.map((photo) => ({ kind: 'photo', photo }));
  if (details.death.year !== null) {
    const after = dated.findIndex((photo) => certainlyAfter(photo.taken, details.death));
    moments.splice(after < 0 ? moments.length : after, 0, { kind: 'death', date: details.death });
  }
  if (details.birth.year !== null) {
    moments.unshift({ kind: 'birth', date: details.birth });
  }
  return { moments, undated };
}

function certainlyAfter(a: PartialDate, b: PartialDate): boolean {
  if (a.year !== b.year) {
    return a.year! > b.year!;
  }
  if (!a.month || !b.month || a.month !== b.month) {
    return !!a.month && !!b.month && a.month > b.month;
  }
  return !!a.day && !!b.day && a.day > b.day;
}
