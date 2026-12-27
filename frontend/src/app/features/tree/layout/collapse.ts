import { FamilyInput } from './types';

/**
 * Hides the descendants of collapsed people, and relatives who were only connected through
 * them, such as a grandson's wife. Returns how many people each collapsed person is hiding.
 */
export function collapse(input: FamilyInput, collapsed: ReadonlySet<number>): { visible: FamilyInput; hidden: Map<number, number> } {
  const hiding = new Map<number, Set<number>>();
  for (const id of collapsed) {
    const branch = branchOf(input, id);
    if (branch.size) {
      hiding.set(id, branch);
    }
  }
  const gone = new Set([...hiding.values()].flatMap((branch) => [...branch]));
  const shown = (id: number | null) => id !== null && !gone.has(id);
  return {
    visible: {
      people: input.people.filter((person) => shown(person.id)),
      partnerships: input.partnerships
        .filter((p) => shown(p.partner1Id) || shown(p.partner2Id))
        .map((p) =>
          shown(p.partner1Id)
            ? { ...p, partner2Id: shown(p.partner2Id) ? p.partner2Id : null }
            : { ...p, partner1Id: p.partner2Id!, partner2Id: null },
        ),
      parentLinks: input.parentLinks.filter((link) => shown(link.parentId) && shown(link.childId)),
    },
    hidden: new Map([...hiding].filter(([id]) => shown(id)).map(([id, branch]) => [id, branch.size])),
  };
}

function branchOf(input: FamilyInput, root: number): Set<number> {
  const children = new Map<number, number[]>();
  const relatives = new Map<number, number[]>(input.people.map((person) => [person.id, []]));
  const join = (a: number, b: number) => {
    relatives.get(a)?.push(b);
    relatives.get(b)?.push(a);
  };
  for (const { parentId, childId } of input.parentLinks) {
    children.set(parentId, [...(children.get(parentId) ?? []), childId]);
    join(parentId, childId);
  }
  input.partnerships.forEach((p) => p.partner2Id !== null && join(p.partner1Id, p.partner2Id));

  const reach = (start: number, next: (id: number) => number[]) => {
    const seen = new Set([start]);
    for (const id of seen) {
      next(id).forEach((other) => seen.add(other));
    }
    return seen;
  };
  const descendants = reach(root, (id) => children.get(id) ?? []);
  descendants.delete(root);
  const connected = reach(root, (id) => relatives.get(id) ?? []);
  const stillConnected = reach(root, (id) => (relatives.get(id) ?? []).filter((other) => !descendants.has(other)));
  return new Set([...connected].filter((id) => !stillConnected.has(id)));
}
