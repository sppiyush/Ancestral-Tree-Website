import { FamilyIndex, PartialDate, Person, PersonDetails, UNKNOWN_DATE, dateText, lifeSpan, nameOf } from './family';

const year = (value: number): PartialDate => ({ year: value, month: null, day: null, precision: 'YEAR' });
const about = (value: number): PartialDate => ({ ...year(value), precision: 'APPROXIMATE' });

function details(changes: Partial<PersonDetails> = {}): PersonDetails {
  return {
    nameEn: null, nameHi: null, gender: 'UNKNOWN', birth: UNKNOWN_DATE, birthPlace: null, death: UNKNOWN_DATE,
    deathPlace: null, lifeStatus: 'UNKNOWN', occupation: null, biography: null, gotra: null, ...changes,
  };
}
const person = (id: number, birth?: number): Person => ({ id, version: 0, photoId: null, reviewState: null, hidden: false, details: details(birth ? { birth: year(birth) } : {}) });

describe('dates and names', () => {
  it('shows a life span with only what is known', () => {
    expect(lifeSpan(details({ birth: year(1921), death: year(1994) }), 'en')).toBe('1921 – 1994');
    expect(lifeSpan(details({ birth: about(1950) }), 'en')).toBe('b. about 1950');
    expect(lifeSpan(details({ death: year(1990) }), 'en')).toBe('d. 1990');
    expect(lifeSpan(details(), 'en')).toBeNull();
  });

  it('never adds a month or day', () => {
    expect(dateText(year(1950), 'en')).toBe('1950');
    expect(dateText({ year: 1950, month: 3, day: null, precision: 'EXACT' }, 'en')).toBe('March 1950');
    expect(dateText({ year: 1950, month: 3, day: 9, precision: 'EXACT' }, 'en')).toBe('9 March 1950');
  });

  it('falls back to the name in the other language', () => {
    expect(nameOf(details({ nameHi: 'सीता' }), 'en')).toBe('सीता');
    expect(nameOf(details({ nameEn: 'Sita', nameHi: 'सीता' }), 'hi')).toBe('सीता');
    expect(nameOf(details(), 'en')).toBeNull();
  });
});

describe('FamilyIndex', () => {
  const link = (id: number, parentId: number, childId: number) => ({ id, parentId, childId, type: 'BIOLOGICAL' as const, partnershipId: null });
  const index = new FamilyIndex({
    people: [person(1), person(2), person(3, 1980), person(4, 1975), person(5)],
    partnerships: [],
    parentLinks: [link(1, 1, 3), link(2, 1, 4), link(3, 2, 4), link(4, 2, 5)],
  });

  it('lists children oldest first', () => {
    expect(index.children(1).map((child) => child.person.id)).toEqual([4, 3]);
  });

  it('includes half-siblings once each', () => {
    expect(index.siblings(4).map((sibling) => sibling.id)).toEqual([3, 5]);
    expect(index.siblings(3).map((sibling) => sibling.id)).toEqual([4]);
  });
});
