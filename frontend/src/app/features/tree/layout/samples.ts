import { FamilyInput, LinkType } from './types';

/** Builds test families in a few words. */
export class FamilyBuilder {
  readonly input: FamilyInput = { people: [], partnerships: [], parentLinks: [] };

  person(birthYear: number | null = null): number {
    const id = this.input.people.length + 1;
    this.input.people.push({ id, birthYear });
    return id;
  }

  marry(partner1Id: number, partner2Id: number | null, startYear: number | null = null): number {
    const id = this.input.partnerships.length + 1;
    this.input.partnerships.push({ id, partner1Id, partner2Id, startYear });
    return id;
  }

  child(parents: number[], birthYear: number | null = null, type: LinkType = 'BIOLOGICAL'): number {
    const id = this.person(birthYear);
    this.link(parents, id, type);
    return id;
  }

  link(parents: number[], childId: number, type: LinkType = 'BIOLOGICAL'): void {
    const couple = this.input.partnerships.find(
      (p) => parents.includes(p.partner1Id) && (parents.length === 1 ? p.partner2Id === null : parents.includes(p.partner2Id!)),
    );
    parents.forEach((parentId) => this.input.parentLinks.push({ parentId, childId, type, partnershipId: couple?.id ?? null }));
  }
}

/** The same shape as the family in scripts/seed.mjs. */
export function sampleFamily() {
  const f = new FamilyBuilder();
  const ramdhani = f.person(1880);
  const sugiya = f.person();
  f.marry(ramdhani, sugiya);
  const baleshwar = f.child([ramdhani, sugiya], 1902);
  const phulmati = f.person(1906);
  f.marry(baleshwar, phulmati, 1922);
  const janaki = f.person(1912);
  f.marry(baleshwar, janaki, 1931);
  const jagdish = f.child([ramdhani, sugiya], 1908);
  f.marry(jagdish, f.person(), 1928);
  const harinandan = f.child([baleshwar, phulmati], 1926);
  const shanti = f.person(1931);
  f.marry(harinandan, shanti, 1949);
  const deolal = f.child([baleshwar, janaki], 1934);
  const urmila = f.person(1940);
  f.marry(deolal, urmila, 1958);
  f.child([baleshwar, janaki], 1937);
  const mohan = f.child([harinandan, shanti], 1953);
  const kiran = f.person(1958);
  f.marry(mohan, kiran, 1979);
  f.child([harinandan, shanti], 1961, 'ADOPTED');
  const suresh = f.child([deolal, urmila], 1962);
  const anita = f.person(1966);
  f.marry(suresh, anita);
  const nandini = f.child([mohan, kiran], 1983);
  f.child([mohan, kiran], 1987);
  const rakesh = f.child([suresh, anita], 1985);
  f.marry(nandini, rakesh, 2010);
  return { input: f.input, baleshwar, phulmati, janaki, mohan, nandini, rakesh, suresh };
}

/** A made-up family of any size, with remarriages, adoptions, in-laws and cousin marriages. */
export function largeFamily(size: number, seed = 7): FamilyInput {
  let state = seed;
  const random = () => ((state = (state * 48271) % 2147483647) / 2147483647);
  const f = new FamilyBuilder();
  const first = f.person(1800);
  const wife = f.person(1804);
  f.marry(first, wife);
  let generation = [[first, wife]];
  for (let year = 1825; f.input.people.length < size; year += 25) {
    const children: { id: number; family: number }[] = [];
    generation.forEach((parents, family) => {
      const count = 1 + Math.floor(random() * 4);
      for (let i = 0; i < count && f.input.people.length < size; i++) {
        children.push({ id: f.child(parents, year + i * 2, random() < 0.05 ? 'ADOPTED' : 'BIOLOGICAL'), family });
      }
    });
    generation = [];
    const single = new Set(children.map((child) => child.id));
    for (const { id, family } of children) {
      if (!single.delete(id) || f.input.people.length >= size) {
        continue;
      }
      const cousin = random() < 0.06 ? children.find((other) => single.has(other.id) && other.family !== family) : undefined;
      if (cousin) {
        single.delete(cousin.id);
      }
      const partner = cousin?.id ?? f.person(year);
      f.marry(id, partner, year + 20);
      generation.push([id, partner]);
      if (!cousin && random() < 0.1 && f.input.people.length + 2 < size) {
        const father = f.person(year - 25);
        const mother = f.person(year - 22);
        f.marry(father, mother);
        f.link([father, mother], partner);
      }
      if (random() < 0.08 && f.input.people.length < size) {
        const second = f.person(year + 5);
        f.marry(id, second, year + 30);
        generation.push([id, second]);
      }
    }
  }
  return f.input;
}
