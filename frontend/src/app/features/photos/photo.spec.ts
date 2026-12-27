import { PartialDate, PersonDetails, UNKNOWN_DATE } from '../family/family';
import { Photo, lifeInPhotos } from './photo';

const year = (value: number): PartialDate => ({ year: value, month: null, day: null, precision: 'YEAR' });
const exact = (value: number, month: number, day: number | null = null): PartialDate => ({ year: value, month, day, precision: 'EXACT' });
const photo = (id: number, taken: PartialDate, lifeStage: Photo['lifeStage'] = null): Photo => ({
  id, personId: 1, version: 0, caption: null, taken, lifeStage, profile: false, width: 1, height: 1,
});
const person = (birth: PartialDate, death: PartialDate) => ({ birth, death }) as PersonDetails;
const shown = (photos: Photo[], details: PersonDetails) =>
  lifeInPhotos(photos, details).moments.map((moment) => (moment.kind === 'photo' ? moment.photo.id : moment.kind));

describe('lifeInPhotos', () => {
  it('runs from birth to death, with anything later after it', () => {
    const photos = [photo(1, exact(1999, 3, 20)), photo(2, year(1950)), photo(3, year(1930)), photo(4, exact(1950, 6, 2)), photo(5, exact(1950, 6))];
    expect(shown(photos, person(year(1926), exact(1999, 3, 14)))).toEqual(['birth', 3, 2, 5, 4, 'death', 1]);
  });

  it('does not claim a photo is from after a death when that is unknown', () => {
    expect(shown([photo(1, year(1999)), photo(2, exact(1999, 3))], person(UNKNOWN_DATE, exact(1999, 3, 14)))).toEqual([1, 2, 'death']);
  });

  it('keeps undated photos apart, by life stage', () => {
    const photos = [photo(1, UNKNOWN_DATE), photo(2, UNKNOWN_DATE, 'YOUTH'), photo(3, UNKNOWN_DATE, 'INFANCY'), photo(4, year(1950))];
    const life = lifeInPhotos(photos, person(UNKNOWN_DATE, UNKNOWN_DATE));
    expect(life.undated.map(({ id }) => id)).toEqual([3, 2, 1]);
    expect(life.moments.length).toBe(1);
  });
});
