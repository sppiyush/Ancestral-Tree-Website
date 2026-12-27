/** What the layout needs to know about a family. No names, no DOM, no Angular. */
export interface FamilyInput {
  people: { id: number; birthYear: number | null }[];
  partnerships: { id: number; partner1Id: number; partner2Id: number | null; startYear: number | null }[];
  parentLinks: { parentId: number; childId: number; type: LinkType; partnershipId: number | null }[];
}

export type LinkType = 'BIOLOGICAL' | 'ADOPTED' | 'STEP';

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Card {
  id: number;
  /** Top left corner. */
  x: number;
  y: number;
  row: number;
}

export interface Drop extends Segment {
  childId: number;
  links: { parentId: number; type: LinkType }[];
}

/** One couple or single parent, with the lines joining them to their children. */
export interface FamilyLines {
  key: string;
  parentIds: number[];
  /** The short line between partners who stand side by side. */
  marriage: Segment | null;
  /** Everything shared by the whole family. */
  trunk: Segment[];
  /** The last piece of line into each child. */
  drops: Drop[];
}

export interface TreeLayout {
  cards: Card[];
  families: FamilyLines[];
  width: number;
  height: number;
}

export const CARD = { width: 136, height: 152 } as const;
/** Space between two partners who stand side by side. */
export const COUPLE_GAP = 36;
/** Two parallel lines closer than this would look like one. */
export const LINE_SPACE = 12;
