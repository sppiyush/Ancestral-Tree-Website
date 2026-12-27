import { FamilyInput, LinkType } from './types';

/** A couple, or one parent, and the children who belong to exactly them. */
export interface Family {
  key: string;
  parents: number[];
  children: { id: number; links: { parentId: number; type: LinkType }[] }[];
  startYear: number;
}

/**
 * Groups parent links into families. A child hangs from a couple only when both partners are
 * recorded as its parents. Otherwise its line starts at the one parent we know about.
 */
export function buildFamilies(input: FamilyInput): Family[] {
  const birth = new Map(input.people.map((person) => [person.id, person.birthYear ?? Infinity]));
  const families = new Map<string, Family>();
  for (const { id, partner1Id, partner2Id, startYear } of [...input.partnerships].sort((a, b) => a.id - b.id)) {
    const parents = [partner1Id, partner2Id].filter((partner) => partner !== null && birth.has(partner)) as number[];
    families.set(`couple-${id}`, { key: `couple-${id}`, parents, children: [], startYear: startYear ?? Infinity });
  }

  const byChild = new Map<number, FamilyInput['parentLinks']>();
  for (const link of input.parentLinks) {
    if (birth.has(link.parentId) && birth.has(link.childId)) {
      byChild.set(link.childId, [...(byChild.get(link.childId) ?? []), link]);
    }
  }
  for (const [childId, links] of [...byChild].sort((a, b) => a[0] - b[0])) {
    const groups = new Map<string, Family['children'][number]>();
    for (const { parentId, type, partnershipId } of [...links].sort((a, b) => a.parentId - b.parentId)) {
      const couple = families.get(`couple-${partnershipId}`);
      const together = couple?.parents.every((parent) =>
        links.some((link) => link.parentId === parent && link.partnershipId === partnershipId),
      );
      let key = `couple-${partnershipId}`;
      if (!couple || !together || !couple.parents.includes(parentId)) {
        key = `single-${parentId}`;
        if (!families.has(key)) {
          families.set(key, { key, parents: [parentId], children: [], startYear: Infinity });
        }
      }
      const child = groups.get(key) ?? { id: childId, links: [] };
      child.links.push({ parentId, type });
      groups.set(key, child);
    }
    groups.forEach((child, key) => families.get(key)!.children.push(child));
  }

  const result = [...families.values()].filter((family) => family.parents.length > 1 || family.children.length > 0);
  result.forEach((family) => family.children.sort((a, b) => compare(birth.get(a.id)!, birth.get(b.id)!) || a.id - b.id));
  return result.sort((a, b) => compare(a.startYear, b.startYear) || compare(a.key, b.key));
}

/** Safe for Infinity, where subtraction gives NaN. */
export function compare<T extends number | string>(a: T, b: T): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
