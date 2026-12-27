import { collapse } from './collapse';
import { layoutTree } from './layout';
import { FamilyBuilder, largeFamily, sampleFamily } from './samples';
import { CARD, FamilyInput, LINE_SPACE, Segment, TreeLayout } from './types';

const cardOf = (layout: TreeLayout, id: number) => layout.cards.find((card) => card.id === id)!;
const overlap = (a1: number, a2: number, b1: number, b2: number) => Math.min(a2, b2) - Math.max(a1, b1);
const box = ({ x1, y1, x2, y2 }: Segment) => ({ left: Math.min(x1, x2), right: Math.max(x1, x2), top: Math.min(y1, y2), bottom: Math.max(y1, y2) });

/** Lists everything wrong with a drawing. Every family must pass this. */
function faults(input: FamilyInput, layout: TreeLayout): string[] {
  const found: string[] = [];
  if (layout.cards.length !== input.people.length) {
    found.push(`${layout.cards.length} cards for ${input.people.length} people`);
  }
  layout.cards.forEach((a, i) =>
    layout.cards.slice(0, i).forEach((b) => {
      if (overlap(a.x, a.x + CARD.width, b.x, b.x + CARD.width) > 0.01 && overlap(a.y, a.y + CARD.height, b.y, b.y + CARD.height) > 0.01) {
        found.push(`cards ${a.id} and ${b.id} overlap`);
      }
    }),
  );

  const all = layout.families.flatMap((family) =>
    [...(family.marriage ? [family.marriage] : []), ...family.trunk, ...family.drops].map((segment) => ({ family, ...box(segment) })),
  );
  for (const line of all) {
    for (const card of layout.cards) {
      if (
        overlap(line.left, line.right, card.x, card.x + CARD.width) > (line.left === line.right ? -0.01 : 0.01) &&
        overlap(line.top, line.bottom, card.y, card.y + CARD.height) > (line.top === line.bottom ? -0.01 : 0.01)
      ) {
        found.push(`a line of ${line.family.key} runs over card ${card.id}`);
      }
    }
  }
  // Two families' lines may cross, but may never run along each other and look joined.
  all.forEach((a, i) =>
    all.slice(0, i).forEach((b) => {
      const upright = a.left === a.right && b.left === b.right && Math.abs(a.left - b.left) < LINE_SPACE - 0.01 && overlap(a.top, a.bottom, b.top, b.bottom) > 0.01;
      const level = a.top === a.bottom && b.top === b.bottom && Math.abs(a.top - b.top) < LINE_SPACE - 0.01 && overlap(a.left, a.right, b.left, b.right) > 0.01;
      if (a.family !== b.family && (upright || level)) {
        found.push(`lines of ${a.family.key} and ${b.family.key} run together`);
      }
    }),
  );

  // Every relationship is drawn exactly once, and its line really reaches both people.
  const drawn: string[] = [];
  for (const family of layout.families) {
    const pieces = [...(family.marriage ? [family.marriage] : []), ...family.trunk, ...family.drops].map(box);
    const touching = (a: (typeof pieces)[number], b: (typeof pieces)[number]) =>
      overlap(a.left, a.right, b.left, b.right) >= -0.01 && overlap(a.top, a.bottom, b.top, b.bottom) >= -0.01;
    const joined = new Set(pieces.slice(0, 1));
    for (const piece of joined) {
      pieces.filter((other) => touching(piece, other)).forEach((other) => joined.add(other));
    }
    if (joined.size !== pieces.length) {
      found.push(`${family.key} is drawn in separate pieces`);
    }
    for (const id of [...family.parentIds, ...family.drops.map((drop) => drop.childId)]) {
      const card = cardOf(layout, id);
      const area = { left: card.x, right: card.x + CARD.width, top: card.y, bottom: card.y + CARD.height };
      if (!pieces.some((piece) => touching(piece, area))) {
        found.push(`${family.key} does not reach ${id}`);
      }
    }
    for (const drop of family.drops) {
      drop.links.forEach((link) => drawn.push(`${link.parentId}>${drop.childId}:${link.type}`));
      if (family.parentIds.some((parent) => cardOf(layout, parent).row >= cardOf(layout, drop.childId).row)) {
        found.push(`${drop.childId} is not below its parents`);
      }
    }
  }
  const expected = input.parentLinks.map((link) => `${link.parentId}>${link.childId}:${link.type}`);
  if (drawn.sort().join() !== expected.sort().join()) {
    found.push('parent lines do not match the family');
  }
  for (const { partner1Id: a, partner2Id: b } of input.partnerships) {
    const count = layout.families.filter((family) => family.parentIds.includes(a) && b !== null && family.parentIds.includes(b)).length;
    if (b !== null && count !== 1) {
      found.push(`partners ${a} and ${b} are joined ${count} times`);
    }
  }
  return [...new Set(found)];
}

function check(input: FamilyInput): TreeLayout {
  const layout = layoutTree(input);
  expect(faults(input, layout)).toEqual([]);
  return layout;
}

describe('tree layout', () => {
  it('draws nothing for an empty tree, and one card for one person', () => {
    expect(layoutTree({ people: [], partnerships: [], parentLinks: [] })).toEqual({ cards: [], families: [], width: 0, height: 0 });
    const f = new FamilyBuilder();
    f.person();
    expect(check(f.input).width).toBe(CARD.width);
  });

  it('puts a couple above the middle of their children, oldest on the left', () => {
    const f = new FamilyBuilder();
    const father = f.person(1950);
    const mother = f.person(1955);
    f.marry(father, mother);
    const younger = f.child([father, mother], 1985);
    const older = f.child([father, mother], 1980);
    const layout = check(f.input);
    expect(cardOf(layout, older).x).toBeLessThan(cardOf(layout, younger).x);
    expect(cardOf(layout, father).x + cardOf(layout, mother).x).toBeCloseTo(cardOf(layout, older).x + cardOf(layout, younger).x);
  });

  it('draws the sample family with five rows and no crossings of generations', () => {
    const { input, baleshwar, phulmati, janaki, nandini, rakesh } = sampleFamily();
    const layout = check(input);
    expect(Math.max(...layout.cards.map((card) => card.row))).toBe(4);
    // Someone who married twice stands between both partners
    const middle = cardOf(layout, baleshwar).x;
    expect((cardOf(layout, phulmati).x - middle) * (cardOf(layout, janaki).x - middle)).toBeLessThan(0);
    // Cousins who married stand side by side, each still under their own parents
    expect(Math.abs(cardOf(layout, nandini).x - cardOf(layout, rakesh).x)).toBeLessThan(CARD.width * 1.5);
  });

  it('handles four marriages', () => {
    const f = new FamilyBuilder();
    const person = f.person(1900);
    for (let i = 0; i < 4; i++) {
      const partner = f.person(1905 + i);
      f.marry(person, partner, 1920 + i);
      f.child([person, partner], 1925 + i);
      f.child([person, partner], 1935 + i);
    }
    check(f.input);
  });

  it('handles an uncle who marries his niece', () => {
    const f = new FamilyBuilder();
    const [father, mother] = [f.person(), f.person()];
    f.marry(father, mother);
    const [uncle, brother] = [f.child([father, mother]), f.child([father, mother])];
    const wife = f.person();
    f.marry(brother, wife);
    const niece = f.child([brother, wife]);
    f.child([brother, wife]);
    f.marry(uncle, niece);
    f.child([uncle, niece]);
    f.child([uncle, niece]);
    const layout = check(f.input);
    expect(cardOf(layout, niece).row).toBe(cardOf(layout, uncle).row + 1);
  });

  it('handles partners without children in different generations', () => {
    const f = new FamilyBuilder();
    const a = f.person();
    const b = f.child([f.child([a])]);
    f.marry(a, b);
    check(f.input);
  });

  it('gives a child with birth and adoptive parents a line from each', () => {
    const f = new FamilyBuilder();
    const couples = [0, 1].map(() => {
      const couple = [f.person(), f.person()];
      f.marry(couple[0], couple[1]);
      return couple;
    });
    const child = f.child(couples[0]);
    f.link(couples[1], child, 'ADOPTED');
    const layout = check(f.input);
    expect(layout.families.flatMap((family) => family.drops.map((drop) => drop.links[0].type)).sort()).toEqual(['ADOPTED', 'BIOLOGICAL']);
  });

  it('starts the line at the known parent when only one partner is recorded as a parent', () => {
    const f = new FamilyBuilder();
    const [mother, stepfather] = [f.person(), f.person()];
    const couple = f.marry(mother, stepfather);
    const child = f.person();
    f.input.parentLinks.push({ parentId: mother, childId: child, type: 'BIOLOGICAL', partnershipId: couple });
    expect(check(f.input).families.find((family) => family.drops.length)!.parentIds).toEqual([mother]);
  });

  it('keeps siblings on one row when only one of them has in-laws in the tree', () => {
    const f = new FamilyBuilder();
    const parents = [f.person(), f.person()];
    f.marry(parents[0], parents[1]);
    const [married, single] = [f.child(parents), f.child(parents)];
    let inLaw = f.person();
    f.marry(married, inLaw);
    for (let i = 0; i < 3; i++) {
      const parent = f.person();
      f.link([parent], inLaw);
      inLaw = parent;
    }
    const layout = check(f.input);
    expect(cardOf(layout, married).row).toBe(cardOf(layout, single).row);
    expect(cardOf(layout, parents[0]).row).toBe(cardOf(layout, married).row - 1);
  });

  it('places people who are not connected beside the family', () => {
    const { input } = sampleFamily();
    input.people.push({ id: 100, birthYear: null }, { id: 101, birthYear: 1990 });
    check(input);
  });

  it('gives the same drawing whatever order the data arrives in', () => {
    const input = largeFamily(120);
    const shuffled = {
      people: [...input.people].reverse(),
      partnerships: [...input.partnerships].reverse(),
      parentLinks: [...input.parentLinks].reverse(),
    };
    expect(layoutTree(shuffled)).toEqual(layoutTree(input));
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('draws a varied family of 150 correctly (%i)', (seed) => {
    check(largeFamily(150, seed));
  });

  it('draws 500 people correctly, in under 100 ms', () => {
    const input = largeFamily(500);
    const layout = check(input);
    const times = Array.from({ length: 7 }, () => {
      const start = performance.now();
      layoutTree(input);
      return performance.now() - start;
    }).sort((a, b) => a - b);
    console.log(`500 people: ${times[3].toFixed(1)} ms, ${Math.round(layout.width)} x ${Math.round(layout.height)}`);
    expect(times[3]).toBeLessThan(100);
  });
});

describe('collapsing a branch', () => {
  it('hides descendants and the partners who joined through them, and counts them', () => {
    const { input, baleshwar } = sampleFamily();
    const { visible, hidden } = collapse(input, new Set([baleshwar]));
    // Left: both great-grandparents, Baleshwar and his two wives, his brother and sister-in-law
    expect(visible.people.length).toBe(7);
    expect(hidden).toEqual(new Map([[baleshwar, 13]]));
    check(visible);
  });

  it('keeps a relative who is still connected another way', () => {
    const { input, mohan, nandini, rakesh } = sampleFamily();
    const { visible } = collapse(input, new Set([mohan]));
    const ids = visible.people.map((person) => person.id);
    expect(ids).not.toContain(nandini);
    expect(ids).toContain(rakesh);
    check(visible);
  });

  it('does nothing for someone without children', () => {
    const { input, rakesh } = sampleFamily();
    expect(collapse(input, new Set([rakesh]))).toEqual({ visible: input, hidden: new Map() });
  });
});
