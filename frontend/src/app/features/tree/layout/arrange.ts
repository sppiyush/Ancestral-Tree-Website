import { Family, compare } from './families';
import { CARD, COUPLE_GAP } from './types';

/** Partners standing side by side, or a gap kept free for a line that passes through a row. */
export interface Block {
  row: number;
  people: number[];
  /** Centre of the first card, or of the passing line. */
  x: number;
}

export interface Arrangement {
  rows: Block[][];
  blockOf: Map<number, Block>;
  /** The free gaps used by each family, by row. */
  passages: Map<string, Map<number, Block>>;
}

const STEP = CARD.width + COUPLE_GAP;
const BLOCK_GAP = 30;
const PASSAGE_WIDTH = 0;
const ROUNDS = 10;
const SETTLING = 40;

/** Where a family's line leaves its parents: between partners, or half way between their cards. */
export function stemX(family: Family, blockOf: Map<number, Block>): number {
  return mean(family.parents.map((parent) => personX(parent, blockOf)));
}

export function personX(id: number, blockOf: Map<number, Block>): number {
  const block = blockOf.get(id)!;
  return block.x + block.people.indexOf(id) * STEP;
}

/** True when partners stand next to each other, so a short line can join them. */
export function sideBySide(family: Family, blockOf: Map<number, Block>): boolean {
  const [a, b] = family.parents;
  const block = blockOf.get(a)!;
  return b !== undefined && block === blockOf.get(b) && Math.abs(block.people.indexOf(a) - block.people.indexOf(b)) === 1;
}

/** Orders and spaces one connected part of the family. */
export function arrange(ids: number[], families: Family[], rowOf: Map<number, number>, birth: Map<number, number>): Arrangement {
  const blockOf = new Map<number, Block>();
  const rows: Block[][] = Array.from({ length: Math.max(...ids.map((id) => rowOf.get(id)!)) + 1 }, () => []);
  for (const people of sideBySideChains(ids, families, rowOf)) {
    const block: Block = { row: rowOf.get(people[0])!, people, x: 0 };
    people.forEach((id) => blockOf.set(id, block));
  }
  const passages = new Map<string, Map<number, Block>>();
  for (const family of families) {
    const parentRows = family.parents.map((parent) => rowOf.get(parent)!);
    const childRows = family.children.map((child) => rowOf.get(child.id)!);
    const own = new Map<number, Block>();
    for (let row = Math.min(...parentRows) + 1; row < Math.max(...parentRows, ...childRows); row++) {
      own.set(row, { row, people: [], x: 0 });
    }
    // The lower partner's own row also needs a gap, because the line passes that partner.
    const lowest = Math.max(...parentRows);
    if (lowest > Math.min(...parentRows)) {
      own.set(lowest, own.get(lowest) ?? { row: lowest, people: [], x: 0 });
    }
    passages.set(family.key, own);
  }

  const familiesOf = new Map<Block, Family[]>();
  /** For each block, the families whose line arrives from above, and where on the block it lands. */
  const arrivals = new Map<Block, { family: Family; person: number | null }[]>();
  const add = <T>(map: Map<Block, T[]>, block: Block, value: T) => {
    const list = map.get(block);
    if (list) {
      list.push(value);
    } else {
      map.set(block, [value]);
    }
  };
  for (const family of families) {
    new Set(family.parents.map((parent) => blockOf.get(parent)!)).forEach((block) => add(familiesOf, block, family));
    family.children.forEach((child) => add(arrivals, blockOf.get(child.id)!, { family, person: child.id }));
    passages.get(family.key)!.forEach((block) => {
      add(familiesOf, block, family);
      add(arrivals, block, { family, person: null });
    });
  }

  /** The horizontal position a family's line has when it comes down into a row. */
  const sourceX = (family: Family, row: number): number => {
    const passage = passages.get(family.key)!.get(row - 1);
    const parents = family.parents.filter((parent) => rowOf.get(parent) === row - 1);
    const points = parents.map((parent) => personX(parent, blockOf));
    return passage ? mean([...points, passage.x]) : points.length ? mean(points) : stemX(family, blockOf);
  };
  const landingX = (block: Block, person: number | null) => (person === null ? block.x : personX(person, blockOf));
  /** Everything a family's line reaches in one row. */
  const targets = (family: Family, row: number): number[] => {
    const points = family.children.filter((child) => rowOf.get(child.id) === row).map((child) => personX(child.id, blockOf));
    const passage = passages.get(family.key)!.get(row);
    return passage ? [...points, passage.x] : points;
  };

  startingOrder(ids, families, blockOf, passages, rows, birth);
  rows.forEach(pack);

  const sortRow = (row: Block[], rowIndex: number) => {
    const keys = new Map<Block, number>();
    for (const block of row) {
      const from = arrivals.get(block);
      if (from) {
        const points = from.map(({ family }) => sourceX(family, rowIndex));
        keys.set(block, mean(points));
        if (block.people.length > 1 && from.length > 1) {
          const ends = from
            .map(({ person }, i) => ({ place: block.people.indexOf(person!), x: points[i] }))
            .sort((a, b) => a.place - b.place);
          if (ends[0].x > ends[ends.length - 1].x) {
            block.people.reverse();
          }
        }
      } else {
        const to = (familiesOf.get(block) ?? []).flatMap((family) => targets(family, rowIndex + 1));
        keys.set(block, to.length ? mean(to) : block.x + ((block.people.length - 1) * STEP) / 2);
      }
    }
    const age = (block: Block) => {
      const child = arrivals.get(block)?.find(({ person }) => person !== null)?.person;
      return child ? birth.get(child)! : Infinity;
    };
    const place = new Map(row.map((block, i) => [block, i]));
    row.sort((a, b) => compare(keys.get(a)!, keys.get(b)!) || compare(age(a), age(b)) || place.get(a)! - place.get(b)!);
  };

  /** Moves each row towards its parents. */
  const down = (reorder: boolean) => {
    rows.forEach((row, rowIndex) => {
      if (reorder) {
        sortRow(row, rowIndex);
        pack(row);
      }
      if (rowIndex === 0 && !reorder) {
        return;
      }
      const wanted = row.map((block) => {
        const from = arrivals.get(block);
        if (from && !towardsChildren(block, rowIndex)) {
          // Without a branch of their own, they stay close beside their brothers and sisters.
          return { x: block.x + mean(from.map(({ family, person }) => sourceX(family, rowIndex) - landingX(block, person))), weight: 0.01 };
        }
        if (from) {
          return { x: block.x + mean(from.map(({ family }) => sourceX(family, rowIndex) - middle(targets(family, rowIndex)))), weight: 1 };
        }
        return towardsChildren(block, rowIndex) ?? { x: block.x, weight: 0.05 };
      });
      spread(row, wanted);
    });
  };
  /** Moves each row over its children. */
  const up = () => {
    for (let rowIndex = rows.length - 2; rowIndex >= 0; rowIndex--) {
      spread(rows[rowIndex], rows[rowIndex].map((block) => towardsChildren(block, rowIndex) ?? { x: block.x, weight: 0.05 }));
    }
  };
  const towardsChildren = (block: Block, rowIndex: number) => {
    const shifts: number[] = [];
    for (const family of familiesOf.get(block) ?? []) {
      const to = targets(family, rowIndex + 1);
      if (to.length) {
        shifts.push(middle(to) - sourceX(family, rowIndex + 1));
      }
    }
    return shifts.length ? { x: block.x + mean(shifts), weight: 1 } : null;
  };
  const crossings = () => {
    let total = 0;
    for (let rowIndex = 1; rowIndex < rows.length; rowIndex++) {
      const edges = rows[rowIndex].flatMap((block) =>
        (arrivals.get(block) ?? []).map(({ family, person }) => ({ from: sourceX(family, rowIndex), to: landingX(block, person) })),
      );
      edges.sort((a, b) => a.from - b.from || a.to - b.to);
      total += inversions(edges.map((edge) => edge.to));
    }
    return total;
  };

  let best = { crossings: Infinity, rows: [] as { block: Block; people: number[]; x: number }[][] };
  for (let round = 0; round < ROUNDS && best.crossings > 0; round++) {
    down(true);
    up();
    const count = crossings();
    if (count < best.crossings) {
      best = { crossings: count, rows: rows.map((row) => row.map((block) => ({ block, people: [...block.people], x: block.x }))) };
    }
  }
  best.rows.forEach((row, i) => {
    rows[i] = row.map(({ block, people, x }) => Object.assign(block, { people, x }));
  });
  for (let i = 0; i < SETTLING; i++) {
    down(false);
    up();
  }
  return { rows, blockOf, passages };
}

/** Joins partners into chains. Someone with several marriages stands between the first two. */
function sideBySideChains(ids: number[], families: Family[], rowOf: Map<number, number>): number[][] {
  const chainOf = new Map(ids.map((id) => [id, [id]]));
  for (const { parents } of families) {
    const [a, b] = parents;
    if (b === undefined || rowOf.get(a) !== rowOf.get(b)) {
      continue;
    }
    const left = chainOf.get(a)!;
    const right = chainOf.get(b)!;
    const isEnd = (chain: number[], id: number) => chain[0] === id || chain[chain.length - 1] === id;
    if (left === right || !isEnd(left, a) || !isEnd(right, b)) {
      continue;
    }
    if (left[left.length - 1] !== a) {
      left.reverse();
    }
    if (right[0] !== b) {
      right.reverse();
    }
    left.push(...right);
    right.forEach((id) => chainOf.set(id, left));
  }
  return [...new Set(ids.map((id) => chainOf.get(id)!))];
}

/** Walks down each branch in birth order, which already gives a tidy drawing for most families. */
function startingOrder(
  ids: number[],
  families: Family[],
  blockOf: Map<number, Block>,
  passages: Map<string, Map<number, Block>>,
  rows: Block[][],
  birth: Map<number, number>,
): void {
  const byParent = new Map<number, Family[]>();
  families.forEach((family) => family.parents.forEach((id) => byParent.set(id, [...(byParent.get(id) ?? []), family])));
  const seen = new Set<Block>();
  const visit = (block: Block) => {
    if (seen.has(block)) {
      return;
    }
    seen.add(block);
    rows[block.row].push(block);
    for (const id of block.people) {
      for (const family of byParent.get(id) ?? []) {
        passages.get(family.key)!.forEach(visit);
        family.children.forEach((child) => visit(blockOf.get(child.id)!));
      }
    }
  };
  [...ids]
    .sort((a, b) => blockOf.get(a)!.row - blockOf.get(b)!.row || compare(birth.get(a)!, birth.get(b)!) || a - b)
    .forEach((id) => visit(blockOf.get(id)!));
}

function halfWidths(block: Block): { left: number; right: number } {
  const half = block.people.length ? CARD.width / 2 : PASSAGE_WIDTH;
  return { left: half, right: half + Math.max(0, block.people.length - 1) * STEP };
}

function distance(a: Block, b: Block): number {
  return halfWidths(a).right + BLOCK_GAP + halfWidths(b).left;
}

function pack(row: Block[]): void {
  row.forEach((block, i) => (block.x = i ? row[i - 1].x + distance(row[i - 1], block) : 0));
}

/**
 * Puts every block as near as possible to where it wants to be without overlaps and without
 * changing the order. This is weighted isotonic regression, solved by merging neighbours.
 */
function spread(row: Block[], wanted: { x: number; weight: number }[]): void {
  let offset = 0;
  const offsets = row.map((block, i) => (offset += i ? distance(row[i - 1], block) : 0));
  const pools: { value: number; weight: number; count: number }[] = [];
  wanted.forEach(({ x, weight }, i) => {
    let pool = { value: x - offsets[i], weight, count: 1 };
    while (pools.length && pools[pools.length - 1].value > pool.value) {
      const last = pools.pop()!;
      const total = last.weight + pool.weight;
      pool = { value: (last.value * last.weight + pool.value * pool.weight) / total, weight: total, count: last.count + pool.count };
    }
    pools.push(pool);
  });
  let i = 0;
  for (const pool of pools) {
    for (let n = 0; n < pool.count; n++, i++) {
      row[i].x = pool.value + offsets[i];
    }
  }
}

function inversions(values: number[]): number {
  let count = 0;
  for (let i = 1; i < values.length; i++) {
    for (let j = 0; j < i; j++) {
      count += values[j] > values[i] ? 1 : 0;
    }
  }
  return count;
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function middle(values: number[]): number {
  return (Math.min(...values) + Math.max(...values)) / 2;
}
