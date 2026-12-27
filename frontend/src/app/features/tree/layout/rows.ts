import { Family } from './families';

/**
 * Gives everyone a generation, counted from the top of their own part of the family. Partners
 * share a row unless one descends from the other's row (an uncle and niece, for example), and
 * children are always below both parents. Also splits the tree into unconnected parts.
 */
export function assignRows(ids: number[], families: Family[]): { rows: Map<number, number>; parts: number[][] } {
  const group = new Map(ids.map((id) => [id, id]));
  const members = new Map(ids.map((id) => [id, [id]]));
  const childrenOf = new Map<number, number[]>(ids.map((id) => [id, []]));
  for (const family of families) {
    for (const parent of family.parents) {
      childrenOf.get(parent)!.push(...family.children.map((child) => child.id));
    }
  }

  const descendsFrom = (from: number, to: number): boolean => {
    const seen = new Set([from]);
    const queue = [from];
    for (const current of queue) {
      for (const member of members.get(current)!) {
        for (const child of childrenOf.get(member)!) {
          const next = group.get(child)!;
          if (next === to) {
            return true;
          }
          if (!seen.has(next)) {
            seen.add(next);
            queue.push(next);
          }
        }
      }
    }
    return false;
  };

  const differentGenerations = generationCheck(ids, families);
  for (const family of families) {
    const { parents } = family;
    if (parents.length < 2 || differentGenerations(family)) {
      continue;
    }
    const [a, b] = parents.map((parent) => group.get(parent)!);
    if (a !== b && !descendsFrom(a, b) && !descendsFrom(b, a)) {
      members.get(b)!.forEach((id) => group.set(id, a));
      members.get(a)!.push(...members.get(b)!);
      members.delete(b);
    }
  }

  const groups = [...members.keys()];
  const below = new Map(groups.map((id) => [id, new Set<number>()]));
  const above = new Map(groups.map((id) => [id, new Set<number>()]));
  for (const id of ids) {
    for (const child of childrenOf.get(id)!) {
      below.get(group.get(id)!)!.add(group.get(child)!);
      above.get(group.get(child)!)!.add(group.get(id)!);
    }
  }

  // Walk outwards one relationship at a time, so relatives of one generation line up.
  const row = new Map<number, number>();
  const parts: number[][] = [];
  for (const start of groups) {
    if (row.has(start)) {
      continue;
    }
    row.set(start, 0);
    const part = [start];
    for (const current of part) {
      for (const [neighbours, step] of [[above, -1], [below, 1]] as const) {
        for (const next of neighbours.get(current)!) {
          if (!row.has(next)) {
            row.set(next, row.get(current)! + step);
            part.push(next);
          }
        }
      }
    }
    settle(part, row, above, below);
    parts.push(part.flatMap((id) => members.get(id)!).sort((a, b) => a - b));
  }
  return { rows: new Map(ids.map((id) => [id, row.get(group.get(id)!)!])), parts };
}

/** Moves people down where needed, so that children are below their parents in every case. */
function settle(part: number[], row: Map<number, number>, above: Map<number, Set<number>>, below: Map<number, Set<number>>): void {
  const waiting = new Map(part.map((id) => [id, above.get(id)!.size]));
  const queue = part.filter((id) => waiting.get(id) === 0);
  for (const current of queue) {
    for (const child of below.get(current)!) {
      row.set(child, Math.max(row.get(child)!, row.get(current)! + 1));
      waiting.set(child, waiting.get(child)! - 1);
      if (waiting.get(child) === 0) {
        queue.push(child);
      }
    }
  }
  for (const id of part) {
    if (!above.get(id)!.size && below.get(id)!.size) {
      row.set(id, Math.min(...[...below.get(id)!].map((child) => row.get(child)!)) - 1);
    }
  }
  const top = Math.min(...part.map((id) => row.get(id)!));
  part.forEach((id) => row.set(id, row.get(id)! - top));
}

/**
 * Tells whether partners are already related across generations, leaving aside their own marriage
 * and children. An uncle and his niece are, so neither is moved out of their own generation.
 */
function generationCheck(ids: number[], families: Family[]): (family: Family) => boolean {
  const relatives = new Map(ids.map((id) => [id, [] as { id: number; step: number; family: Family }[]]));
  for (const family of families) {
    const [a, b] = family.parents;
    if (b !== undefined) {
      relatives.get(a)!.push({ id: b, step: 0, family });
      relatives.get(b)!.push({ id: a, step: 0, family });
    }
    for (const child of family.children) {
      for (const parent of family.parents) {
        relatives.get(parent)!.push({ id: child.id, step: 1, family });
        relatives.get(child.id)!.push({ id: parent, step: -1, family });
      }
    }
  }
  return (couple) => {
    const [a, b] = couple.parents;
    if ([a, b].some((id) => relatives.get(id)!.every(({ family }) => family === couple))) {
      return false; // one of them has no other relatives here
    }
    const generation = new Map([[a, 0]]);
    for (const [current, own] of generation) {
      for (const { id, step, family } of relatives.get(current)!) {
        if (family !== couple && !generation.has(id)) {
          generation.set(id, own + step);
          if (id === b) {
            return own + step !== 0;
          }
        }
      }
    }
    return false;
  };
}
