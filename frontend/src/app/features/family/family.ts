import { Language } from '../../core/language';

export type Precision = 'EXACT' | 'YEAR' | 'APPROXIMATE' | 'UNKNOWN';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER' | 'UNKNOWN';
export type LifeStatus = 'LIVING' | 'DECEASED' | 'UNKNOWN';
export type ParentType = 'BIOLOGICAL' | 'ADOPTED' | 'STEP';
export type EndReason = 'DEATH' | 'DIVORCE' | 'SEPARATION' | 'UNKNOWN';
export type RelationKind = 'PARENT' | 'PARTNER' | 'CHILD' | 'SIBLING';

export interface PartialDate {
  year: number | null;
  month: number | null;
  day: number | null;
  precision: Precision;
}

export interface PersonDetails {
  nameEn: string | null;
  nameHi: string | null;
  gender: Gender;
  birth: PartialDate;
  birthPlace: string | null;
  death: PartialDate;
  deathPlace: string | null;
  lifeStatus: LifeStatus;
  occupation: string | null;
  biography: string | null;
  gotra: string | null;
}

export interface Person {
  id: number;
  version: number;
  details: PersonDetails;
  /** The photo for their card. */
  photoId: number | null;
  /** Null for hidden people. */
  reviewState: 'NOT_REVIEWED' | 'VERIFIED' | 'NEEDS_REVIEW' | null;
  /** A living person whose details the server left out for this viewer. */
  hidden: boolean;
}

export interface PartnershipDetails {
  start: PartialDate;
  end: PartialDate;
  endReason: EndReason | null;
}

export interface Partnership {
  id: number;
  version: number;
  partner1Id: number;
  partner2Id: number | null;
  details: PartnershipDetails;
}

export interface ParentLink {
  id: number;
  parentId: number;
  childId: number;
  type: ParentType;
  partnershipId: number | null;
}

export interface Graph {
  people: Person[];
  partnerships: Partnership[];
  parentLinks: ParentLink[];
}

export type Visibility = 'PRIVATE' | 'MEMBERS' | 'PUBLIC';
export type Viewer = 'OWNER' | 'MODERATOR' | 'MEMBER' | 'VISITOR';

export interface Tree {
  id: number;
  districtId: number;
  block: string | null;
  village: string | null;
  familyName: string;
  ownerRelationship: string | null;
  status: 'DRAFT' | 'SUBMITTED' | 'VERIFIED' | 'CHANGES_REQUESTED';
  visibility: Visibility;
  version: number;
  people: number;
  /** Who the person looking at it is to this tree. */
  viewer: Viewer;
  /** People changed since the review. */
  waiting: number;
  verifiedAt: string | null;
}

export interface Relation {
  kind: RelationKind;
  toPersonId: number;
  parentType?: ParentType;
  otherPersonId?: number;
  sharedParentIds?: number[];
  partnershipId?: number;
  partnership?: PartnershipDetails;
}

export const UNKNOWN_DATE: PartialDate = { year: null, month: null, day: null, precision: 'UNKNOWN' };

/** A name in the reader's language if there is one, otherwise in the other. Null when no name is known. */
export function nameOf(details: PersonDetails, language: Language): string | null {
  return language === 'hi' ? (details.nameHi ?? details.nameEn) : (details.nameEn ?? details.nameHi);
}

const WORDS = {
  en: { about: (year: number) => `about ${year}`, born: (date: string) => `b. ${date}`, died: (date: string) => `d. ${date}` },
  hi: { about: (year: number) => `लगभग ${year}`, born: (date: string) => `जन्म ${date}`, died: (date: string) => `मृत्यु ${date}` },
};

/** A date in full, showing only what is known. Null when nothing is. */
export function dateText(date: PartialDate, language: Language): string | null {
  if (date.precision === 'UNKNOWN' || date.year === null) {
    return null;
  }
  if (date.precision === 'APPROXIMATE') {
    return WORDS[language].about(date.year);
  }
  if (date.precision === 'YEAR' || date.month === null) {
    return String(date.year);
  }
  const month = new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', { month: 'long' }).format(
    new Date(2000, date.month - 1, 1),
  );
  return [date.day, month, date.year].filter((part) => part !== null).join(' ');
}

/** The day something happened on the website, such as "27 December 2026". */
export function dayText(when: string, language: Language): string {
  return new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'long' }).format(new Date(when));
}

function yearText(date: PartialDate, language: Language): string | null {
  return date.year === null ? null : date.precision === 'APPROXIMATE' ? WORDS[language].about(date.year) : String(date.year);
}

/** Such as "1921 – 1994" or "b. about 1950". Null when neither date is known. */
export function lifeSpan(details: PersonDetails, language: Language): string | null {
  const birth = yearText(details.birth, language);
  const death = yearText(details.death, language);
  if (birth && death) {
    return `${birth} – ${death}`;
  }
  return birth ? WORDS[language].born(birth) : death ? WORDS[language].died(death) : null;
}

/** Quick answers about who is related to whom. */
export class FamilyIndex {
  private readonly people: Map<number, Person>;

  constructor(readonly graph: Graph) {
    this.people = new Map(graph.people.map((person) => [person.id, person]));
  }

  person(id: number): Person | undefined {
    return this.people.get(id);
  }

  parents(id: number): { person: Person; link: ParentLink }[] {
    return this.graph.parentLinks
      .filter((link) => link.childId === id)
      .map((link) => ({ person: this.people.get(link.parentId)!, link }));
  }

  children(id: number): { person: Person; link: ParentLink }[] {
    return this.graph.parentLinks
      .filter((link) => link.parentId === id)
      .map((link) => ({ person: this.people.get(link.childId)!, link }))
      .sort((a, b) => byBirth(a.person, b.person));
  }

  partnerships(id: number): { partner: Person | null; partnership: Partnership }[] {
    return this.graph.partnerships
      .filter((p) => p.partner1Id === id || p.partner2Id === id)
      .map((partnership) => {
        const partnerId = partnership.partner1Id === id ? partnership.partner2Id : partnership.partner1Id;
        return { partner: partnerId === null ? null : this.people.get(partnerId)!, partnership };
      })
      .sort((a, b) => (a.partnership.details.start.year ?? 9999) - (b.partnership.details.start.year ?? 9999));
  }

  childrenOfPartnership(id: number): Person[] {
    const ids = new Set(this.graph.parentLinks.filter((link) => link.partnershipId === id).map((link) => link.childId));
    return [...ids].map((child) => this.people.get(child)!).sort(byBirth);
  }

  /** Anyone who shares at least one parent. */
  siblings(id: number): Person[] {
    const parents = new Set(this.parents(id).map((parent) => parent.person.id));
    const ids = new Set(
      this.graph.parentLinks.filter((link) => parents.has(link.parentId) && link.childId !== id).map((link) => link.childId),
    );
    return [...ids].map((sibling) => this.people.get(sibling)!).sort(byBirth);
  }
}

/** Oldest first. People without a birth year come last, in the order they were added. */
export function byBirth(a: Person, b: Person): number {
  return (a.details.birth.year ?? 9999) - (b.details.birth.year ?? 9999) || a.id - b.id;
}
